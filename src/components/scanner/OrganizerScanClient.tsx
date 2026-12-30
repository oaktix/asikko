"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Html5Qrcode } from "html5-qrcode";
import {
  ArrowLeft,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  Wifi,
  WifiOff,
  CloudUpload,
  Download,
  RefreshCw,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useNetworkStatus } from "@/components/mobile/hooks/useNetworkStatus";
import { useSyncStatus } from "@/components/mobile/hooks/useSyncStatus";
import {
  validateTicket,
  markCheckedInLocally,
  type ScanDataset,
  type ValidationReason,
} from "@/lib/mobile/scan/validate";
import {
  downloadDataset,
  loadDataset,
  persistDataset,
} from "@/lib/mobile/scan/dataset-client";
import { enqueue } from "@/lib/mobile/sync/queue";
import { drainCheckIns } from "@/lib/mobile/scan/sync-checkins";
import { getDeviceId } from "@/lib/mobile/scan/device";
import { purgeExpiredDatasets } from "@/lib/mobile/scan/download-manager";

interface Props {
  eventId: string;
  eventTitle: string;
}

interface ScanHistoryItem {
  code: string;
  status: "success" | "error";
  name?: string;
  tier?: string;
  error?: string;
  source: "online" | "offline";
  time: string;
}

interface ResultView {
  ok: boolean;
  name?: string;
  tier?: string | null;
  ref?: string | null;
  code?: string;
  error?: string;
  source: "online" | "offline";
  /** True when the rejection is specifically "ticket already used/scanned". */
  alreadyUsed?: boolean;
  /** ISO timestamp of the prior check-in (online ALREADY_SCANNED only). */
  usedAt?: string | null;
  /** Diagnostic line (HTTP status / server code / sent code) for debugging. */
  debug?: string | null;
}

const REASON_MESSAGES: Record<ValidationReason, string> = {
  NOT_FOUND: "Ticket not found for this event",
  WRONG_EVENT: "Ticket belongs to a different event",
  CANCELLED: "This ticket has been cancelled",
  REFUNDED: "This ticket was refunded",
  ALREADY_SCANNED: "Ticket already scanned!",
  INVALID_STATUS: "This ticket is invalid",
  DEPARTURE_CANCELLED: "This departure has been cancelled",
  OUTSIDE_WINDOW: "Not boarding now. Check the departure date and time",
};

export default function OrganizerScanClient({ eventId, eventTitle }: Props) {
  const router = useRouter();
  const net = useNetworkStatus();
  const { pendingCount, refresh: refreshSync } = useSyncStatus();

  const [result, setResult] = useState<ResultView | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [scannerActive, setScannerActive] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [dataset, setDataset] = useState<ScanDataset | null>(null);
  const [hasOfflineData, setHasOfflineData] = useState(false);
  const [downloading, setDownloading] = useState(false);
  // Hidden scan diagnostic. The verify HTTP status / server code / sent code is
  // still captured on every error (result.debug), but only RENDERED when this
  // flag is on. Re-enable for future debugging from the browser console:
  //   localStorage.setItem("asikko_scan_debug", "1")  (then reload)
  const [scanDebug] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage?.getItem("asikko_scan_debug") === "1"
  );
  const [history, setHistory] = useState<ScanHistoryItem[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(`scan_history_${eventId}`);
      return saved ? JSON.parse(saved) : [];
    }
    return [];
  });

  const html5QrcodeRef = useRef<Html5Qrcode | null>(null);
  const datasetRef = useRef<ScanDataset | null>(null);
  const deviceId = useRef<string>("");
  const bulkModeRef = useRef(false);
  const autoResumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultRef = useRef<ResultView | null>(null);

  // Keep bulk mode in a ref so the (memoized) scan handler sees the latest value.
  useEffect(() => {
    bulkModeRef.current = bulkMode;
  }, [bulkMode]);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  const isOffline = net === "offline";

  // Keep a ref to the dataset so the (memoized) scan handler always sees latest.
  useEffect(() => {
    datasetRef.current = dataset;
  }, [dataset]);

  const saveToHistory = useCallback(
    (item: ScanHistoryItem) => {
      setHistory((prev) => {
        const updated = [item, ...prev].slice(0, 20);
        localStorage.setItem(`scan_history_${eventId}`, JSON.stringify(updated));
        return updated;
      });
    },
    [eventId]
  );

  const playSound = useCallback((type: "success" | "error") => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const audioCtx = new Ctx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      if (type === "success") {
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
        osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
      } else {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(150, audioCtx.currentTime);
        osc.frequency.linearRampToValueAtTime(80, audioCtx.currentTime + 0.4);
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.4);
      }
    } catch {
      /* audio errors ignored */
    }
  }, []);

  /** Mark a ticket used in the local dataset + persist (encrypted). */
  const markLocalUsed = useCallback(async (ticketId: string) => {
    const current = datasetRef.current;
    if (!current) return;
    const next = markCheckedInLocally(current, ticketId);
    datasetRef.current = next;
    setDataset(next);
    await persistDataset(next);
  }, []);

  /** OFFLINE / fallback path: validate against the local dataset instantly. */
  const verifyOffline = useCallback(
    async (code: string) => {
      const ds = datasetRef.current;
      const v = validateTicket(ds, { code, eventId });

      if (!v.ok) {
        playSound("error");
        const alreadyUsed = v.reason === "ALREADY_SCANNED";
        const msg = alreadyUsed
          ? "Ticket already used"
          : v.reason
            ? REASON_MESSAGES[v.reason]
            : "Invalid ticket";
        setResult({ ok: false, error: msg, code, source: "offline", alreadyUsed });
        saveToHistory({
          code,
          status: "error",
          error: alreadyUsed ? "Already used" : msg,
          source: "offline",
          time: new Date().toLocaleTimeString(),
        });
        return;
      }

      // Valid — mark used locally and enqueue for sync.
      const ticketId = v.ticketId!;
      const scannedAt = new Date().toISOString();
      await markLocalUsed(ticketId);
      await enqueue({
        type: "check_in",
        payload: {
          eventId,
          ticketId,
          unique_code: code,
          scannedAt,
          deviceId: deviceId.current,
        },
        idempotencyKey: `${deviceId.current}:${ticketId}`,
      });
      await refreshSync();

      playSound("success");
      setResult({
        ok: true,
        name: v.attendee?.name ?? "Guest",
        tier: v.attendee?.ticket_type ?? "General Admission",
        ref: v.attendee?.ticket_ref ?? null,
        code,
        source: "offline",
      });
      saveToHistory({
        code,
        status: "success",
        name: v.attendee?.name ?? "Guest",
        tier: v.attendee?.ticket_type ?? "GA",
        source: "offline",
        time: new Date().toLocaleTimeString(),
      });
    },
    [eventId, markLocalUsed, playSound, refreshSync, saveToHistory]
  );

  /** ONLINE path: POST verify; on network failure, fall back to offline. */
  const verifyOnline = useCallback(
    async (code: string) => {
      try {
        const res = await fetch("/api/tickets/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId, ticketCode: code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // Business rejection (already used / invalid) — show it, don't fall back.
          playSound("error");
          const alreadyUsed = data.code === "ALREADY_SCANNED";
          const usedAt = data.scannedAt ?? data.ticket?.scanned_at ?? null;
          const msg = alreadyUsed
            ? "Ticket already used"
            : data.error || "Failed to verify ticket";
          const debug = `online HTTP ${res.status}${
            data.code ? " · " + data.code : ""
          } · code=${code} · evt=${eventId.slice(0, 8)}`;
          setResult({ ok: false, error: msg, code, source: "online", alreadyUsed, usedAt, debug });
          saveToHistory({
            code,
            status: "error",
            error: alreadyUsed ? "Already used" : msg,
            source: "online",
            time: new Date().toLocaleTimeString(),
          });
          return;
        }

        // Server recorded the check-in. Reflect it in the local dataset so
        // subsequent OFFLINE scans of the same ticket dedupe correctly.
        const ds = datasetRef.current;
        if (ds) {
          const t = ds.tickets.find((x) => x.unique_code === code);
          if (t) await markLocalUsed(t.ticket_id);
        }

        playSound("success");
        setResult({
          ok: true,
          name: data.attendee?.name ?? "Guest",
          tier: data.attendee?.ticket_type?.name ?? "General Admission",
          ref: data.attendee?.ticket_ref ?? null,
          code: data.attendee?.unique_code ?? code,
          source: "online",
        });
        saveToHistory({
          code,
          status: "success",
          name: data.attendee?.name ?? "Guest",
          tier: data.attendee?.ticket_type?.name ?? "GA",
          source: "online",
          time: new Date().toLocaleTimeString(),
        });
      } catch (err) {
        // Network/parse failure mid-verify → fall back to the offline validator.
        if (datasetRef.current) {
          await verifyOffline(code);
        } else {
          playSound("error");
          const msg = "No internet and no offline data downloaded";
          const debug = `online threw · ${String(
            (err as Error)?.message ?? err
          ).slice(0, 80)} · code=${code} · evt=${eventId.slice(0, 8)}`;
          setResult({ ok: false, error: msg, code, source: "online", debug });
          saveToHistory({
            code,
            status: "error",
            error: msg,
            source: "online",
            time: new Date().toLocaleTimeString(),
          });
        }
      }
    },
    [eventId, markLocalUsed, playSound, saveToHistory, verifyOffline]
  );

  const resumeScanning = useCallback(() => {
    setResult(null);
    if (html5QrcodeRef.current) html5QrcodeRef.current.resume();
  }, []);

  const handleScan = useCallback(
    async (code: string) => {
      setVerifying(true);
      setResult(null);
      if (navigator.vibrate) navigator.vibrate([60]);

      // Network-FIRST. The server verify is authoritative (it also marks the
      // ticket used). verifyOnline already falls back to the offline validator
      // on a genuine network failure when a dataset is present. We must NOT
      // branch eagerly on navigator.onLine — it can wrongly report offline and
      // route a perfectly-online scan to a stale/empty local dataset, making
      // every ticket read as "not found / wrong event". Only go offline-first
      // when the browser is DEFINITIVELY offline and we actually have a dataset.
      const definitelyOffline =
        typeof navigator !== "undefined" && navigator.onLine === false;
      if (definitelyOffline && datasetRef.current) {
        await verifyOffline(code);
      } else if (definitelyOffline) {
        playSound("error");
        const msg = "Offline — download this event for offline scanning first";
        setResult({ ok: false, error: msg, code, source: "offline" });
      } else {
        await verifyOnline(code);
      }
      setVerifying(false);

      // BULK MODE: auto-resume after a short cooldown so the operator can keep
      // scanning without tapping "Scan Next" between every ticket.
      if (bulkModeRef.current) {
        autoResumeTimer.current = setTimeout(
          () => {
            autoResumeTimer.current = null;
            if (html5QrcodeRef.current && !html5QrcodeRef.current.isScanning) {
              resumeScanning();
            }
          },
          resultRef.current?.ok ? 2200 : 4500,
        );
      }
    },
    [playSound, resumeScanning, verifyOffline, verifyOnline]
  );

  const startScanner = useCallback(async () => {
    try {
      const cameras = await Html5Qrcode.getCameras();
      if (!cameras || cameras.length === 0) {
        toast.error("No cameras detected on this device.");
        return;
      }
      const backCamera =
        cameras.find(
          (c) =>
            c.label.toLowerCase().includes("back") ||
            c.label.toLowerCase().includes("environment")
        ) || cameras[0];

      const scanner = new Html5Qrcode("reader");
      html5QrcodeRef.current = scanner;

      await scanner.start(
        backCamera.id,
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          let code = decodedText;
          try {
            const parsed = JSON.parse(decodedText);
            if (parsed.code) code = parsed.code;
          } catch {
            /* plain code */
          }
          scanner.pause();
          void handleScan(code);
        },
        () => {
          /* skip noisy decode errors */
        }
      );
      setScannerActive(true);
    } catch (err: unknown) {
      toast.error((err as Error).message || "Failed to start scanner.");
    }
  }, [handleScan]);

  const stopScanner = useCallback(async () => {
    if (autoResumeTimer.current) {
      clearTimeout(autoResumeTimer.current);
      autoResumeTimer.current = null;
    }
    if (html5QrcodeRef.current && html5QrcodeRef.current.isScanning) {
      await html5QrcodeRef.current.stop();
      html5QrcodeRef.current = null;
      setScannerActive(false);
    }
  }, []);

  // Mount: device id, purge expired datasets, load any existing dataset, start camera.
  useEffect(() => {
    deviceId.current = getDeviceId();
    let cancelled = false;
    (async () => {
      await purgeExpiredDatasets();
      const ds = await loadDataset(eventId);
      if (!cancelled && ds) {
        setDataset(ds);
        datasetRef.current = ds;
        setHasOfflineData(true);
      }
    })();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void startScanner();
    return () => {
      cancelled = true;
      void stopScanner();
    };
  }, [eventId, startScanner, stopScanner]);

  // Drain queued check-ins when connectivity returns.
  useEffect(() => {
    if (net === "online" || net === "slow") {
      void drainCheckIns().then(() => void refreshSync());
    }
  }, [net, refreshSync]);

  const handleDownload = useCallback(async () => {
    setDownloading(true);
    try {
      await downloadDataset(eventId);
      const ds = await loadDataset(eventId);
      if (ds) {
        setDataset(ds);
        datasetRef.current = ds;
        setHasOfflineData(true);
      }
      toast.success("Event downloaded for offline scanning");
    } catch (err) {
      toast.error((err as Error).message || "Download failed");
    } finally {
      setDownloading(false);
    }
  }, [eventId]);

  const handleForceSync = useCallback(async () => {
    const n = await drainCheckIns();
    await refreshSync();
    toast.success(n > 0 ? `Synced ${n} check-in(s)` : "Nothing pending to sync");
  }, [refreshSync]);

  // Running counts from the local dataset (offline mode).
  const totalTickets = dataset?.tickets.length ?? 0;
  const checkedIn = dataset
    ? dataset.tickets.filter((t) => t.status === "used" || t.checked_in).length
    : 0;

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-white flex flex-col">
      {/* Header */}
      <header className="p-3 sm:p-4 border-b border-white/10 flex items-center justify-between bg-black/40 backdrop-blur-md sticky top-0 z-20">
        <button
          onClick={async () => {
            await stopScanner();
            router.push("/scan");
          }}
          className="min-h-[44px] min-w-[44px] inline-flex items-center gap-2 -ml-2 px-3 py-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" /> Back
        </button>
        <div className="text-center">
          <p className="text-[10px] text-flame-400 font-bold uppercase tracking-widest">
            Organizer Mode
          </p>
          <h2 className="text-sm font-bold truncate max-w-[180px]">{eventTitle}</h2>
        </div>
        <div className="flex items-center gap-2">
          {/* Online / Offline indicator */}
          <span
            className={cn(
              "flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide",
              isOffline
                ? "bg-gold-500/15 text-gold-400"
                : "bg-bamboo-500/15 text-bamboo-400"
            )}
          >
            {isOffline ? (
              <WifiOff className="w-3 h-3" />
            ) : (
              <Wifi className="w-3 h-3" />
            )}
            {isOffline ? "Offline" : "Online"}
          </span>
        </div>
      </header>

      {/* Status bar: counts + pending sync */}
      <div className="px-3 sm:px-4 py-2.5 bg-white/[0.03] border-b border-white/5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-4">
          {hasOfflineData ? (
            <span className="text-zinc-300">
              <span className="font-bold text-bamboo-400">{checkedIn}</span>
              <span className="text-zinc-500"> / {totalTickets} checked in</span>
            </span>
          ) : (
            <span className="text-zinc-500">No offline dataset</span>
          )}
        </div>
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* BULK MODE toggle — auto-resumes scanning after each ticket */}
          <button
            onClick={() => setBulkMode((v) => !v)}
            aria-pressed={bulkMode}
            className={cn(
              "min-h-[36px] flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide px-3 py-1.5 rounded-full border transition-colors cursor-pointer",
              bulkMode
                ? "bg-flame-500/20 text-flame-300 border-flame-500/40"
                : "bg-white/[0.03] text-zinc-500 border-white/10 hover:text-zinc-300"
            )}
          >
            <Zap className={cn("w-3 h-3", bulkMode && "animate-pulse")} />
            {bulkMode ? "Bulk ON" : "Bulk"}
          </button>
          {pendingCount > 0 ? (
            <button
              onClick={handleForceSync}
              className="min-h-[36px] flex items-center gap-1.5 text-gold-400 font-bold px-2 py-1 cursor-pointer"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              {pendingCount} pending
            </button>
          ) : (
            <span className="flex items-center gap-1.5 text-bamboo-400 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" /> Synced
            </span>
          )}
          {!hasOfflineData ? (
            <button
              onClick={handleDownload}
              disabled={downloading || isOffline}
              className="min-h-[36px] flex items-center gap-1.5 text-flame-400 font-bold disabled:opacity-40 px-2 py-1 cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Download
            </button>
          ) : (
            <button
              onClick={handleDownload}
              disabled={downloading || isOffline}
              className="min-h-[36px] flex items-center gap-1.5 text-zinc-400 font-bold disabled:opacity-40 px-2 py-1 cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Refresh
            </button>
          )}
        </div>
      </div>

      <main className="flex-1 flex flex-col md:flex-row gap-6 p-4 sm:p-6 max-w-6xl mx-auto w-full pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
        <div className="flex-1 flex flex-col items-center justify-center gap-6">
          <div className="relative w-full max-w-sm aspect-square bg-zinc-950 border border-white/10 rounded-[24px] overflow-hidden shadow-2xl">
            <div id="reader" className="w-full h-full object-cover" />

            {scannerActive && !verifying && !result && (
              <div className="absolute inset-0 border-[2px] border-dashed border-white/30 pointer-events-none rounded-[24px] animate-pulse">
                <div className="absolute top-1/2 left-0 w-full h-[2px] bg-white shadow-lg shadow-white/50 animate-bounce" />
              </div>
            )}

            {verifying && (
              <div className="absolute inset-0 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-10 h-10 text-white animate-spin" />
                <p className="font-semibold text-sm text-zinc-300">Validating pass…</p>
              </div>
            )}

            {/* SUCCESS — big check, large touch target */}
            {result?.ok && (
              <div className="absolute inset-0 bg-bamboo-950/95 backdrop-blur-sm flex flex-col items-center justify-center text-center p-6 space-y-4">
                <CheckCircle2 className="w-20 h-20 text-bamboo-400 animate-bounce" />
                <div>
                  <p className="text-[11px] text-bamboo-400 font-semibold uppercase tracking-wider">
                    Access Granted
                    {result.source === "offline" && (
                      <span className="ml-1 text-gold-400">· Offline</span>
                    )}
                  </p>
                  <h3 className="text-2xl sm:text-3xl font-bold font-heading text-white mt-1">
                    {result.name}
                  </h3>
                  <p className="text-zinc-300 text-sm mt-1">
                    Tier: <span className="font-semibold text-white">{result.tier}</span>
                  </p>
                  {result.ref && (
                    <p className="text-zinc-400 text-xs mt-1">
                      Ref: <span className="font-mono">{result.ref}</span>
                    </p>
                  )}
                </div>
                <button
                  onClick={resumeScanning}
                  className="px-6 py-3.5 rounded-full bg-white text-black font-semibold hover:opacity-90 transition-opacity text-sm w-full max-w-[240px] shadow-sm min-h-[48px] flex items-center justify-center cursor-pointer"
                >
                  Scan Next Ticket
                </button>
              </div>
            )}

            {/* ALREADY USED — distinct gold state so staff read it instantly */}
            {result && !result.ok && result.alreadyUsed && (
              <div className="absolute inset-0 bg-gold-950/95 backdrop-blur-sm flex flex-col items-center justify-center text-center p-6 space-y-4">
                <AlertTriangle className="w-20 h-20 text-gold-400 animate-bounce" />
                <div>
                  <p className="text-[11px] text-gold-300 font-semibold uppercase tracking-wider">
                    Already Checked In
                    {result.source === "offline" && (
                      <span className="ml-1 text-gold-400">· Offline</span>
                    )}
                  </p>
                  <h3 className="text-xl sm:text-2xl font-bold text-white mt-2 leading-snug">
                    Ticket Already Used
                  </h3>
                  {result.usedAt && (
                    <p className="text-gold-200/80 text-xs mt-2">
                      Checked in{" "}
                      {new Date(result.usedAt).toLocaleString("en-NG", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  )}
                  {result.ref && (
                    <p className="text-gold-200/60 text-xs mt-1">
                      Ref: <span className="font-mono">{result.ref}</span>
                    </p>
                  )}
                </div>
                <button
                  onClick={resumeScanning}
                  className="px-6 py-3.5 rounded-full bg-white text-black font-bold hover:opacity-90 transition-opacity text-sm w-full max-w-[240px] shadow-sm min-h-[48px] flex items-center justify-center cursor-pointer"
                >
                  Scan Next Ticket
                </button>
              </div>
            )}

            {/* ERROR — big X, large touch target (not-found / wrong event / invalid) */}
            {result && !result.ok && !result.alreadyUsed && (
              <div className="absolute inset-0 bg-[#160000]/95 backdrop-blur-sm flex flex-col items-center justify-center text-center p-6 space-y-4">
                <XCircle className="w-20 h-20 text-[#FF3D1F] animate-bounce" />
                <div>
                  <p className="text-[11px] text-[#FF3D1F] font-semibold uppercase tracking-wider">
                    Access Denied
                    {result.source === "offline" && (
                      <span className="ml-1 text-gold-400">· Offline</span>
                    )}
                  </p>
                  <h3 className="text-xl font-bold text-white mt-2 leading-snug">
                    {result.error}
                  </h3>
                  {scanDebug && result.debug && (
                    <p className="text-[#FF3D1F]/70 text-[10px] font-mono mt-3 break-all max-w-[280px] mx-auto">
                      {result.debug}
                    </p>
                  )}
                </div>
                <button
                  onClick={resumeScanning}
                  className="px-6 py-3.5 rounded-full bg-white text-black font-bold hover:opacity-90 transition-opacity text-sm w-full max-w-[240px] shadow-sm min-h-[48px] flex items-center justify-center cursor-pointer"
                >
                  Scan Next Ticket
                </button>
              </div>
            )}
          </div>

          {isOffline && !hasOfflineData && (
            <p className="text-xs text-gold-400 text-center max-w-xs">
              You are offline and have no downloaded dataset. Reconnect and tap
              Download to enable offline scanning.
            </p>
          )}
        </div>

        {/* History */}
        <div className="w-full md:w-80 flex flex-col bg-[#16181A] border border-white/10 rounded-[20px] p-5 h-[420px] shadow-sm">
          <h3 className="text-sm font-semibold tracking-tight text-white mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <span className="flex items-center gap-2">
              <History className="w-4 h-4 text-zinc-400" /> Check-In Stream
            </span>
            <span className="text-[11px] font-mono text-zinc-400">{history.length}</span>
          </h3>
          <div className="flex-1 overflow-y-auto space-y-2.5 custom-scrollbar pr-1">
            {history.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center text-xs text-zinc-500 p-4">
                Validated tickets will appear here live.
              </div>
            ) : (
              history.map((h, i) => (
                <div
                  key={i}
                  className={cn(
                    "p-3 rounded-[14px] border text-xs flex justify-between items-center transition-colors",
                    h.status === "success"
                      ? "bg-bamboo-500/10 border-bamboo-500/20 text-bamboo-400"
                      : "bg-[#FF3D1F]/10 border-[#FF3D1F]/20 text-[#FF3D1F]"
                  )}
                >
                  <div className="space-y-0.5 truncate flex-1 mr-2">
                    <p className="font-semibold truncate text-white">
                      {h.status === "success" ? h.name : "Invalid Pass"}
                    </p>
                    <p className="text-[10px] text-zinc-400 truncate">
                      {h.status === "success" ? h.tier : h.error}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-[10px] text-zinc-400">{h.time}</p>
                    <p
                      className={cn(
                        "text-[9px] font-semibold uppercase tracking-wider",
                        h.source === "offline"
                          ? "text-gold-400"
                          : "text-zinc-500"
                      )}
                    >
                      {h.source}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
