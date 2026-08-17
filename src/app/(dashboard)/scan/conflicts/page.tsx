import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, AlertTriangle } from "lucide-react";

/**
 * Duplicate-scan conflict review (Phase 4).
 *
 * Reads `check_in_conflicts` through the session (RLS) client — the migration's
 * SELECT policy scopes rows to the event organizer, assigned scanners, and
 * admins (admins see everything via public.is_admin()). Conflicts are detected
 * server-side on `POST /api/scan/sync` when the same ticket is checked in by
 * two devices; this view surfaces them so they are never silently dropped (#4).
 */
interface ConflictRow {
  id: string;
  ticket_id: string | null;
  event_id: string | null;
  device_id: string | null;
  scanned_at: string | null;
  conflicting_device: string | null;
  conflicting_scanned_at: string | null;
  resolution: string | null;
  detail: { unique_code?: string | null } | null;
  created_at: string;
  events: { title: string } | { title: string }[] | null;
  tickets: { ticket_ref: string | null; holder_name: string | null }
    | { ticket_ref: string | null; holder_name: string | null }[]
    | null;
}

function one<T>(v: T | T[] | null): T | null {
  if (!v) return null;
  return Array.isArray(v) ? v[0] ?? null : v;
}

export default async function ConflictsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("check_in_conflicts")
    .select(
      `
      id, ticket_id, event_id, device_id, scanned_at,
      conflicting_device, conflicting_scanned_at, resolution, detail, created_at,
      events:event_id ( title ),
      tickets:ticket_id ( ticket_ref, holder_name )
    `
    )
    .order("created_at", { ascending: false })
    .limit(200);

  const conflicts = (data as ConflictRow[] | null) ?? [];

  return (
    <div className="space-y-8 pb-12">
      <div className="flex items-center gap-3">
        <Link
          href="/scan"
          className="flex items-center gap-2 text-zinc-400 hover:text-white text-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center">
          <AlertTriangle className="w-6 h-6 text-amber-500" />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-heading">Duplicate Scans</h1>
          <p className="text-zinc-400">
            Tickets checked in by more than one device. Detected automatically on
            sync.
          </p>
        </div>
      </div>

      {conflicts.length === 0 ? (
        <div className="glass-card p-12 flex flex-col items-center text-center space-y-3 border-dashed border-white/5 bg-transparent">
          <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center text-emerald-500">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <p className="text-lg font-bold">No conflicts</p>
          <p className="text-zinc-500 text-sm max-w-xs">
            No duplicate check-ins have been detected for your events.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {conflicts.map((c) => {
            const ev = one(c.events);
            const tk = one(c.tickets);
            return (
              <div
                key={c.id}
                className="glass-card p-5 border-amber-500/20 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <p className="font-bold">{ev?.title ?? "Event"}</p>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      c.resolution === "unresolved"
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-emerald-500/15 text-emerald-400"
                    }`}
                  >
                    {c.resolution ?? "unresolved"}
                  </span>
                </div>
                <p className="text-sm text-zinc-300">
                  {tk?.holder_name ?? "Guest"}
                  {tk?.ticket_ref && (
                    <span className="text-zinc-500 font-mono text-xs">
                      {" "}
                      · {tk.ticket_ref}
                    </span>
                  )}
                  {c.detail?.unique_code && (
                    <span className="text-zinc-600 font-mono text-xs">
                      {" "}
                      · {c.detail.unique_code}
                    </span>
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-white/[0.03] p-2.5">
                    <p className="text-zinc-500">Incoming device</p>
                    <p className="font-mono text-zinc-300 truncate">
                      {c.device_id ?? "—"}
                    </p>
                    <p className="text-zinc-500 mt-1">
                      {c.scanned_at
                        ? new Date(c.scanned_at).toLocaleString()
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white/[0.03] p-2.5">
                    <p className="text-zinc-500">First check-in</p>
                    <p className="font-mono text-zinc-300 truncate">
                      {c.conflicting_device ?? "—"}
                    </p>
                    <p className="text-zinc-500 mt-1">
                      {c.conflicting_scanned_at
                        ? new Date(c.conflicting_scanned_at).toLocaleString()
                        : "—"}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
