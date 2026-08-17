import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ShieldAlert, Megaphone } from "lucide-react";
import AdminBroadcastForm, {
  type BroadcastEvent,
} from "@/components/admin/AdminBroadcastForm";

export const dynamic = "force-dynamic";

export default async function AdminBroadcastPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/admin");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  // Authoritative role from profiles only — never trust client metadata.
  const userRole = profile?.role;

  if (userRole !== "admin" && userRole !== "super_admin") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center bg-white border border-[#E0DAD0] rounded-2xl shadow-sm">
        <ShieldAlert className="w-16 h-16 text-rose-500 mb-4" />
        <h1 className="text-2xl font-bold font-heading text-zinc-800">
          Unauthorized Access
        </h1>
        <p className="text-zinc-500 max-w-md mt-2 text-sm">
          Broadcasting platform-wide notifications is strictly reserved for
          administrative accounts.
        </p>
      </div>
    );
  }

  // Lightweight event list for the attendee-audience picker (most recent first).
  const { data: events } = await supabase
    .from("events")
    .select("id, title, start_date")
    .order("start_date", { ascending: false })
    .limit(200);

  const eventList: BroadcastEvent[] = (events ?? []).map((e) => ({
    id: e.id as string,
    title: (e.title as string) ?? "Untitled event",
    start_date: (e.start_date as string) ?? null,
  }));

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-bold font-heading flex items-center gap-2.5">
          <Megaphone className="w-8 h-8 text-indigo-500" /> Broadcast
        </h1>
        <p className="text-zinc-500 mt-1">
          Send a push, in-app, and optional email notification to a broad
          audience. Reuses Asikko Pulse — each recipient&apos;s notification
          preferences are respected.
        </p>
      </div>

      <AdminBroadcastForm events={eventList} />
    </div>
  );
}
