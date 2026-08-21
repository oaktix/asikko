import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ShieldAlert, Calendar, Plus } from "lucide-react";
import Link from "next/link";
import EventManagementList from "@/components/admin/EventManagementList";
import { getEventsWithOrganizers } from "@/lib/admin/events";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/admin");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const userRole = profile?.role || user.user_metadata?.role;

  if (userRole !== "admin" && userRole !== "super_admin") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center bg-white border border-[#FF3D1F] rounded-2xl shadow-sm">
        <ShieldAlert className="w-16 h-16 text-flame-500 mb-4" />
        <h1 className="text-2xl font-bold font-heading text-zinc-800">Unauthorized Access</h1>
        <p className="text-zinc-500 max-w-md mt-2 text-sm">
          Platform events moderation is strictly reserved for administrative accounts.
        </p>
      </div>
    );
  }

  const events = await getEventsWithOrganizers();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2.5">
            <Calendar className="w-8 h-8 text-[#FF3D1F]" /> Platform Events &amp; Moderation
          </h1>
          <p className="text-[var(--color-muted)]">
            Monitor all listings, enforce safety standards, and handle event statuses.
          </p>
        </div>
        <Link
          href="/admin/events/new"
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF3D1F] hover:bg-[#0D0D0D] text-white text-sm font-bold transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" /> Create Event
        </Link>
      </div>

      <EventManagementList initialEvents={events || []} />
    </div>
  );
}
