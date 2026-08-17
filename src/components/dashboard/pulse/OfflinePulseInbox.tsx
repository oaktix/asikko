"use client";

import { useMemo } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import OfflineDataBadge from "@/components/mobile/OfflineDataBadge";
import { useOfflineData } from "@/components/mobile/hooks/useOfflineData";

interface PulseNotification {
  id: string;
  type?: string;
  title: string;
  body?: string | null;
  link?: string | null;
  read_at?: string | null;
  created_at?: string;
}

/** Cache record stored under `pulse:${userId}`. */
interface PulseRecord extends Record<string, unknown> {
  id: string;
  items: PulseNotification[];
}

/**
 * Asikko Pulse inbox — the attendee's recent updates/notifications. Hydrates
 * from IndexedDB so previously-synced Pulse items browse offline, then
 * revalidates from Supabase. Read-only.
 */
export default function OfflinePulseInbox({
  userId,
  limit = 8,
}: {
  userId: string;
  limit?: number;
}) {
  const supabase = useMemo(() => createClient(), []);
  const cacheKey = `pulse:${userId}`;

  const { data, fromCache, stale } = useOfflineData<PulseRecord>(
    "pulse",
    cacheKey,
    async () => {
      const { data: rows } = await supabase
        .from("notifications")
        .select("id, type, title, body, link, read_at, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);
      return { id: cacheKey, items: (rows ?? []) as PulseNotification[] };
    }
  );

  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-bold font-heading">Pulse</h2>
        <OfflineDataBadge fromCache={fromCache} stale={stale} />
      </div>

      {items.length === 0 ? (
        <div className="glass-card p-6 flex items-center gap-3 text-sm text-zinc-500">
          <Bell className="w-5 h-5 text-indigo-500 shrink-0" />
          <span>No updates yet. Follow organizers to see their latest here.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => {
            const when = n.created_at
              ? formatDistanceToNow(new Date(n.created_at), { addSuffix: true })
              : "";
            const inner = (
              <div
                className={`glass-card p-4 flex gap-3 transition-colors ${
                  n.link ? "hover:border-indigo-500/30" : ""
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-indigo-600/10 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4 text-indigo-500" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-sm line-clamp-1">{n.title}</p>
                  {n.body && (
                    <p className="text-xs text-zinc-500 line-clamp-2 mt-0.5">{n.body}</p>
                  )}
                  {when && <p className="text-[11px] text-zinc-600 mt-1">{when}</p>}
                </div>
                {!n.read_at && (
                  <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1.5" aria-label="Unread" />
                )}
              </div>
            );
            return n.link ? (
              <Link key={n.id} href={n.link} className="block">
                {inner}
              </Link>
            ) : (
              <div key={n.id}>{inner}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
