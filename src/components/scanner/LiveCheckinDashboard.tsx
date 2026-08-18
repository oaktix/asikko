"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ScanLine, Users, Ticket, Percent, Radio } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface RecentCheckin {
  name: string;
  ticket_type: string;
  source: string;
  scanned_at: string | null;
}

interface Stats {
  capacity: number | null;
  sold: number;
  checked_in: number;
  remaining: number;
  rate: number;
  by_type: Array<{ ticket_type: string; sold: number; checked_in: number; remaining: number }>;
  recent: RecentCheckin[];
}

export default function LiveCheckinDashboard({
  eventId,
  eventTitle,
}: {
  eventId: string;
  eventTitle: string;
}) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const supabase = useRef(createClient());

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/scan/stats/${eventId}`, { cache: "no-store" });
      if (res.ok) {
        setStats(await res.json());
        setLastUpdate(new Date());
      }
    } catch {
      /* transient */
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 15_000);
    return () => clearInterval(poll);
  }, [load]);

  // Realtime: refetch stats whenever a new check-in is recorded.
  useEffect(() => {
    const channel = supabase.current
      .channel(`checkin-live-${eventId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "check_in_audit", filter: `event_id=eq.${eventId}` },
        () => {
          setLive(true);
          load();
        },
      )
      .subscribe();

    return () => {
      supabase.current.removeChannel(channel);
    };
  }, [eventId, load]);

  const full = stats && stats.capacity !== null && stats.sold >= stats.capacity;

  return (
    <div className="space-y-6">
      {/* Live header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold",
              live ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "bg-zinc-100 dark:bg-zinc-900 text-zinc-500",
            )}
          >
            <Radio className={cn("w-3.5 h-3.5", live && "animate-pulse")} />
            {live ? "Live" : "Connected"}
          </span>
          {lastUpdate && (
            <span className="text-xs text-zinc-400">
              Updated {lastUpdate.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
        </div>
        <Link
          href={`/scan/${eventId}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 transition-colors"
        >
          <ScanLine className="w-4 h-4" /> Open scanner
        </Link>
      </div>

      {/* Big counters */}
      {loading && !stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-500 uppercase tracking-wider">
              <CheckInIcon /> Checked in
            </div>
            <p className="mt-2 text-3xl font-bold font-heading text-zinc-900 dark:text-white">
              {stats?.checked_in ?? 0}
            </p>
            <p className="text-xs text-zinc-400">
              of {stats?.sold ?? 0} sold{stats?.capacity ? ` · capacity ${stats.capacity}` : ""}
            </p>
          </div>
          <div className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-500 uppercase tracking-wider">
              <Users className="w-3.5 h-3.5" /> Inside now
            </div>
            <p className="mt-2 text-3xl font-bold font-heading text-zinc-900 dark:text-white">
              {stats?.checked_in ?? 0}
            </p>
            <p className="text-xs text-zinc-400">tickets scanned at the door</p>
          </div>
          <div
            className={cn(
              "p-5 rounded-2xl border bg-white dark:bg-zinc-950/60",
              full ? "border-amber-300 dark:border-amber-500/40" : "border-zinc-200 dark:border-zinc-800",
            )}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-500 uppercase tracking-wider">
              <Percent className="w-3.5 h-3.5" /> Capacity used
            </div>
            <p className="mt-2 text-3xl font-bold font-heading text-zinc-900 dark:text-white">
              {stats?.rate ?? 0}%
            </p>
            <p className={cn("text-xs", full ? "text-amber-600 font-bold" : "text-zinc-400")}>
              {full ? "Event is at full capacity" : "tickets scanned vs sold"}
            </p>
          </div>
        </div>
      )}

      {/* Per-tier breakdown */}
      {stats?.by_type && stats.by_type.length > 0 && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 p-5 space-y-3">
          <p className="text-sm font-bold text-zinc-900 dark:text-white">By ticket type</p>
          {stats.by_type.map((t) => (
            <div key={t.ticket_type} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-zinc-600 dark:text-zinc-300 min-w-0 truncate">{t.ticket_type}</span>
              <div className="flex items-center gap-4 shrink-0">
                <span className="flex items-center gap-1.5 text-xs text-zinc-500">
                  <Ticket className="w-3.5 h-3.5" /> {t.sold} sold
                </span>
                <span className="w-24 h-2 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-500"
                    style={{ width: `${t.sold > 0 ? Math.round((t.checked_in / t.sold) * 100) : 0}%` }}
                  />
                </span>
                <span className="w-10 text-right font-bold text-indigo-600 dark:text-indigo-400">{t.checked_in}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recent feed */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <p className="text-sm font-bold text-zinc-900 dark:text-white">Recent check-ins</p>
          <span className="text-xs text-zinc-400">{stats?.recent?.length ?? 0} shown</span>
        </div>
        <div className="max-h-[320px] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/60">
          {(stats?.recent ?? []).length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-zinc-400">No check-ins yet — scanning will show up here live.</p>
          ) : (
            stats!.recent.map((r, i) => (
              <div key={i} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold shrink-0">
                    {r.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">{r.name}</p>
                    <p className="text-xs text-zinc-400">
                      {r.ticket_type}
                      {r.source === "offline" && <span className="ml-1 text-amber-500 font-bold">· offline</span>}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-zinc-400 shrink-0">
                  {r.scanned_at ? new Date(r.scanned_at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" }) : "—"}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function CheckInIcon() {
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}