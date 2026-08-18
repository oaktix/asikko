import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { Megaphone, CalendarDays } from "lucide-react";
import UpdateComposer from "@/components/organizer/UpdateComposer";

interface OrganizerUpdateRow {
  id: string;
  title: string;
  body: string;
  event_id: string | null;
  published_at: string | null;
  created_at: string;
  events?: { title: string | null } | null;
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-NG", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default async function OrganizerUpdatesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Authoritative role gate — organizers (vendors) only.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "vendor") redirect("/dashboard");

  // Own updates (newest first) + linked event titles.
  const { data: updatesData } = await supabase
    .from("organizer_updates")
    .select("id, title, body, event_id, published_at, created_at, events:event_id (title)")
    .eq("organizer_id", user.id)
    .order("created_at", { ascending: false });

  const updates = (updatesData || []) as unknown as OrganizerUpdateRow[];

  // Events for the optional "link to event" selector.
  const { data: events } = await supabase
    .from("events")
    .select("id, title")
    .eq("organizer_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  // Current follower reach.
  const { data: followerCountData } = await supabase.rpc("follower_count", {
    p_organizer_id: user.id,
  });
  const followerCount = Number(followerCountData) || 0;

  return (
    <div className="space-y-8 pb-12">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-12 h-12 rounded-xl bg-[#9432F9]/10 flex items-center justify-center">
          <Megaphone className="w-6 h-6 text-[#9432F9]" />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-heading">Updates</h1>
          <p className="text-zinc-500 dark:text-zinc-400">
            Broadcast news to everyone who follows you — straight to their inbox.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Composer */}
        <div className="lg:col-span-2">
          <UpdateComposer events={events || []} followerCount={followerCount} />
        </div>

        {/* Past updates */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold font-heading">Recent Updates</h2>
          <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
            {updates.length === 0 ? (
              <div className="glass-card p-8 text-center text-sm text-zinc-500 bg-white dark:bg-zinc-900 border border-[#8155AD] dark:border-white/10 rounded-2xl">
                No updates yet. Post your first one to reach your followers.
              </div>
            ) : (
              updates.map((u) => (
                <div
                  key={u.id}
                  className="p-4 rounded-2xl border border-[#8155AD] dark:border-white/10 bg-white dark:bg-zinc-900 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100 line-clamp-2">
                      {u.title}
                    </h4>
                    <span className="text-[10px] text-zinc-400 whitespace-nowrap pt-0.5">
                      {relativeTime(u.published_at || u.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-3 leading-relaxed">
                    {u.body}
                  </p>
                  {u.events?.title && (
                    <p className="text-[10px] text-zinc-400 flex items-center gap-1.5">
                      <CalendarDays className="w-3 h-3 text-[#9432F9]" /> {u.events.title}
                    </p>
                  )}
                  <div className="pt-2 border-t border-[#8155AD] dark:border-white/5">
                    <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                      Sent to {followerCount.toLocaleString()} follower
                      {followerCount === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
