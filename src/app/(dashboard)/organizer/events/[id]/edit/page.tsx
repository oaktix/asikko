import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import EventCreationWizard from "@/components/organizer/EventCreationWizard";
import { Calendar } from "lucide-react";
import Link from "next/link";

interface EditEventPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditEventPage({ params }: EditEventPageProps) {
  const resolvedParams = await params;
  const { id } = resolvedParams;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch the event and check ownership
  const { data: event } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!event) {
    notFound();
  }

  // Check ownership: only organizer themselves or admin/superadmin can edit
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role;
  const isAuthorized = event.organizer_id === user.id || role === "admin" || role === "super_admin";

  if (!isAuthorized) {
    redirect("/organizer/events");
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-xl bg-[#FF3D1F]/10 flex items-center justify-center">
          <Calendar className="w-6 h-6 text-[#FF3D1F]" />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-heading">Edit Event</h1>
          <p className="text-zinc-400">Update details for &quot;{event.title}&quot;</p>
        </div>
      </div>

      <nav aria-label="More for this event" className="flex flex-wrap gap-2">
        {[["website", "Website"], ["embed", "Embed on your site"], ["departures", "Departures"]].map(([path, label]) => (
          <Link key={path} href={`/organizer/events/${id}/${path}`} className="inline-flex min-h-11 items-center rounded-full border border-white/10 bg-white/5 px-5 text-sm font-bold text-white hover:bg-white/10">{label}</Link>
        ))}
      </nav>

      <EventCreationWizard event={event} />
    </div>
  );
}
