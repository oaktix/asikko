"use client";

/**
 * Downloaded-events manager (Phase 4).
 *
 * Lists encrypted offline scan datasets stored in IndexedDB with event name,
 * download date, last sync, ticket count and storage size. Per-dataset actions:
 * Refresh (re-download + re-encrypt), Force Sync (drain queued check-ins),
 * Delete. Also lets the organizer download any scannable event for offline use.
 *
 * Calls `purgeExpiredDatasets` on mount so finished events don't linger (#5).
 */
import { useCallback, useEffect, useState } from "react";
import {
  Download,
  RefreshCw,
  Trash2,
  CloudUpload,
  HardDrive,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { useNetworkStatus } from "@/components/mobile/hooks/useNetworkStatus";
import {
  listDatasets,
  deleteDataset,
  purgeExpiredDatasets,
  type ScanDatasetMeta,
} from "@/lib/mobile/scan/download-manager";
import { downloadDataset } from "@/lib/mobile/scan/dataset-client";
import { drainCheckIns } from "@/lib/mobile/scan/sync-checkins";

interface ScannableEvent {
  id: string;
  title: string;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(ms: number | null): string {
  if (!ms) return "Never";
  return new Date(ms).toLocaleString();
}

export default function DownloadedEventsManager({
  events,
}: {
  events: ScannableEvent[];
}) {
  const net = useNetworkStatus();
  const isOffline = net === "offline";
  const [datasets, setDatasets] = useState<ScanDatasetMeta[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const list = await listDatasets();
    setDatasets(list);
    setLoaded(true);
  }, []);

  useEffect(() => {
    (async () => {
      await purgeExpiredDatasets();
      await refresh();
    })();
  }, [refresh]);

  const handleDownload = useCallback(
    async (eventId: string) => {
      setBusy(eventId);
      try {
        await downloadDataset(eventId);
        await refresh();
        toast.success("Downloaded for offline scanning");
      } catch (err) {
        toast.error((err as Error).message || "Download failed");
      } finally {
        setBusy(null);
      }
    },
    [refresh]
  );

  const handleDelete = useCallback(
    async (eventId: string) => {
      setBusy(eventId);
      try {
        await deleteDataset(eventId);
        await refresh();
        toast.success("Offline data removed");
      } finally {
        setBusy(null);
      }
    },
    [refresh]
  );

  const handleForceSync = useCallback(async () => {
    const n = await drainCheckIns();
    await refresh();
    toast.success(n > 0 ? `Synced ${n} check-in(s)` : "Nothing pending to sync");
  }, [refresh]);

  const downloadedIds = new Set(datasets.map((d) => d.eventId));
  const notDownloaded = events.filter((e) => !downloadedIds.has(e.id));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-indigo-500" />
          <h2 className="text-lg font-bold font-heading">Offline Scanning</h2>
        </div>
        <button
          onClick={handleForceSync}
          className="flex items-center gap-1.5 text-xs font-bold text-amber-500 hover:text-amber-400"
        >
          <CloudUpload className="w-4 h-4" /> Force Sync
        </button>
      </div>

      {/* Downloaded datasets */}
      {loaded && datasets.length > 0 && (
        <div className="space-y-3">
          {datasets.map((d) => (
            <div
              key={d.eventId}
              className="glass-card p-4 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="font-bold truncate">{d.eventName || "Event"}</p>
                <p className="text-xs text-zinc-500">
                  {d.ticketCount} tickets · {formatBytes(d.sizeBytes)}
                </p>
                <p className="text-[11px] text-zinc-600 mt-0.5">
                  Downloaded {formatDate(d.downloadedAt)} · Synced{" "}
                  {formatDate(d.lastSyncedAt)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleDownload(d.eventId)}
                  disabled={busy === d.eventId || isOffline}
                  title="Refresh"
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40"
                >
                  {busy === d.eventId ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4 text-indigo-400" />
                  )}
                </button>
                <button
                  onClick={() => handleDelete(d.eventId)}
                  disabled={busy === d.eventId}
                  title="Delete offline data"
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4 text-red-400" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Events available to download */}
      {notDownloaded.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">
            Available to download
          </p>
          {notDownloaded.map((e) => (
            <div
              key={e.id}
              className="flex items-center justify-between gap-4 p-3 rounded-xl border border-white/5 bg-white/[0.02]"
            >
              <p className="font-medium truncate">{e.title}</p>
              <button
                onClick={() => handleDownload(e.id)}
                disabled={busy === e.id || isOffline}
                className="flex items-center gap-1.5 text-xs font-bold text-indigo-400 hover:text-indigo-300 disabled:opacity-40 shrink-0"
              >
                {busy === e.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Download
              </button>
            </div>
          ))}
        </div>
      )}

      {isOffline && (
        <p className="text-xs text-amber-500">
          You are offline — downloads and refreshes require internet.
        </p>
      )}
    </div>
  );
}
