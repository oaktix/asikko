import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import LiveCheckinDashboard from "@/components/scanner/LiveCheckinDashboard";

export const dynamic = "force-dynamic";

export default async function OrganizerLivePage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: event, error } = await supabase
    .from("events")
    .select("id, title, organizer_id")
    .eq("id", eventId)
    .single();
  if (error || !event) notFound();

  let isAuthorized = event.organizer_id === user.id;
  if (!isAuthorized) {
    const { data: scannerAssignment } = await supabase
      .from("scanners")
      .select("id")
      .eq("event_id", eventId)
      .eq("staff_id", user.id)
      .single();
    if (scannerAssignment) isAuthorized = true;
  }
  if (!isAuthorized) redirect("/organizer?error=unauthorized");

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">{event.title}</h1>
        <p className="text-sm text-zinc-500 mt-0.5">Live check-in dashboard</p>
      </div>
      <LiveCheckinDashboard eventId={event.id} eventTitle={event.title} />
    </div>
  );
}