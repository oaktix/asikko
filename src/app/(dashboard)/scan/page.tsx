import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Ticket, Calendar, ArrowRight, ShieldAlert, AlertTriangle } from "lucide-react";
import DownloadedEventsManager from "@/components/scanner/DownloadedEventsManager";

export default async function ScanDashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // 1. Fetch events owned by user (organizer)
  const { data: ownedEvents } = await supabase
    .from("events")
    .select("id, title, start_date, status")
    .eq("organizer_id", user.id)
    .order("start_date", { ascending: true });

  // 2. Fetch events assigned to user as staff
  const { data: staffAssignments } = await supabase
    .from("scanners")
    .select(`
      event_id,
      events:event_id (
        id,
        title,
        start_date,
        status
      )
    `)
    .eq("staff_id", user.id);

  const assignedEvents = staffAssignments
    ?.map((sa: { events: { id: string; title: string; start_date: string; status: string } | { id: string; title: string; start_date: string; status: string }[] | null }) => {
      const ev = sa.events;
      return Array.isArray(ev) ? ev[0] : ev;
    })
    .filter((e): e is { id: string; title: string; start_date: string; status: string } => !!e) || [];

  // Combine and deduplicate events
  const allEventsMap = new Map();
  ownedEvents?.forEach(e => allEventsMap.set(e.id, { ...e, role: "Organizer" }));
  assignedEvents.forEach((e: { id: string; title: string; start_date: string; status: string }) => {
    if (!allEventsMap.has(e.id)) {
      allEventsMap.set(e.id, { ...e, role: "Staff Scanner" });
    }
  });

  const scanEvents = Array.from(allEventsMap.values());

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.08] dark:border-white/10 pb-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 flex items-center justify-center shrink-0">
            <Ticket className="w-5 h-5 text-[#FF3D1F]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-zinc-900 dark:text-white">
              Staff Gate Scanner
            </h1>
            <p className="text-sm text-zinc-500 mt-0.5">
              Select an event to launch high-speed camera validation console.
            </p>
          </div>
        </div>
        <Link
          href="/scan/conflicts"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-black/10 dark:border-white/10 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:border-black/30 dark:hover:border-white/30 transition-colors self-start sm:self-auto"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-gold-500" /> View Sync Conflicts
        </Link>
      </div>

      {scanEvents.length === 0 ? (
        <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-12 flex flex-col items-center text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-zinc-100 dark:bg-white/5 flex items-center justify-center text-zinc-400">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <p className="text-lg font-bold font-heading text-zinc-900 dark:text-white">No active events for scanning</p>
            <p className="text-zinc-500 text-sm max-w-sm mx-auto mt-1">
              You must be the event organizer or assigned as scanner staff to validate attendees at the gate.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {scanEvents.map((event) => {
            const startDate = event.start_date ? new Date(event.start_date) : null;
            return (
              <div
                key={event.id}
                className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-6 flex flex-col justify-between hover:border-black/20 dark:hover:border-white/20 transition-all shadow-sm group"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 dark:bg-white/10 text-zinc-800 dark:text-zinc-200 border border-black/5 dark:border-white/5 uppercase tracking-wider">
                      {event.role}
                    </span>
                    <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                      {event.status}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold font-heading text-zinc-900 dark:text-white mb-2 line-clamp-1">
                    {event.title}
                  </h3>
                  <p className="text-zinc-500 text-xs flex items-center gap-1.5 mt-2">
                    <Calendar className="w-3.5 h-3.5 text-[#FF3D1F]" />
                    {startDate ? startDate.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "No Date Set"}
                  </p>
                </div>
                
                <Link 
                  href={`/scan/${event.id}`}
                  className="mt-6 w-full py-3 rounded-full bg-black dark:bg-white text-white dark:text-black font-semibold text-sm hover:opacity-90 transition-opacity text-center flex items-center justify-center gap-2 group shadow-sm"
                >
                  Launch Gate Scanner 
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {scanEvents.length > 0 && (
        <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-6 shadow-sm">
          <DownloadedEventsManager
            events={scanEvents.map((e) => ({ id: e.id, title: e.title }))}
          />
        </div>
      )}
    </div>
  );
}
