import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Bus, Calendar, Code2, Globe, Plus, MapPin, Eye, Radio } from "lucide-react";
import Image from "next/image";
import ShareButton from "@/components/organizer/ShareButton";
import ManageTiersButton from "@/components/organizer/ManageTiersButton";
import DeleteEventButton from "@/components/organizer/DeleteEventButton";
import DuplicateEventButton from "@/components/organizer/DuplicateEventButton";

export default async function VendorEventsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: events } = await supabase
    .from("events")
    .select("*, tickets(count)")
    .eq("organizer_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-10 pb-12">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b border-white/10">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#FF3D1F] block mb-2 font-heading">
            Lineup Management
          </span>
          <h1 className="text-3xl sm:text-4xl font-black font-heading tracking-tight text-white mb-2">
            My Events
          </h1>
          <p className="text-[#8D969E] text-base">
            Create, edit, duplicate, and monitor your active live performances.
          </p>
        </div>
        <Link
          href="/organizer/events/new"
          className="px-7 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.97] flex items-center gap-2 shadow-md shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-black" /> Create Event
        </Link>
      </div>

      {!events || events.length === 0 ? (
        <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-12 flex flex-col items-center text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
            <Calendar className="w-8 h-8 text-zinc-500" />
          </div>
          <div>
            <p className="text-xl font-bold font-heading text-white">No events published yet</p>
            <p className="text-[#8D969E] text-sm max-w-xs mx-auto mt-1">
              Create your first live lineup and start distributing digital passes.
            </p>
          </div>
          <Link
            href="/organizer/events/new"
            className="mt-4 px-7 py-3 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 transition-all active:scale-95 shadow-md"
          >
            Create Your First Event
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {events.map((event) => {
            const startDate = event.start_date ? new Date(event.start_date) : null;
            const ticketsSold = event.tickets?.[0]?.count || 0;

            return (
              <div
                key={event.id}
                className="rounded-[20px] bg-[#16181A] border border-white/10 hover:border-white/20 p-5 sm:p-6 flex flex-col lg:flex-row gap-6 items-start lg:items-center justify-between transition-all shadow-sm group"
              >
                <div className="flex items-center gap-5 w-full lg:w-auto min-w-0">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-[14px] bg-black overflow-hidden relative shrink-0 border border-white/10">
                    {event.featured_image ? (
                      <Image
                        src={event.featured_image}
                        alt={event.title}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-black flex items-center justify-center">
                        <Calendar className="w-8 h-8 text-zinc-700" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-xl font-bold font-heading text-white group-hover:text-[#FF3D1F] transition-colors truncate">
                      {event.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-2 text-xs text-[#8D969E]">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#FF3D1F]" />
                        <span>{startDate ? startDate.toLocaleDateString() : "TBA"}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                        <span className="truncate max-w-[200px]">{event.venue_details?.name || "Virtual Venue"}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-6 w-full lg:w-auto justify-between lg:justify-end border-t lg:border-t-0 border-white/5 pt-4 lg:pt-0">
                  <div className="text-left sm:text-center">
                    <span className="text-[10px] text-[#8D969E] uppercase font-bold tracking-wider block mb-1">
                      Status
                    </span>
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                        event.status === "published"
                          ? "bg-white/10 text-white border border-white/10"
                          : "bg-white/5 text-zinc-400 border border-white/5"
                      }`}
                    >
                      {event.status}
                    </span>
                  </div>

                  <div className="text-left sm:text-center">
                    <span className="text-[10px] text-[#8D969E] uppercase font-bold tracking-wider block mb-1">
                      Tickets Sold
                    </span>
                    <p className="text-xl font-black font-heading text-white">{ticketsSold}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto pt-2 sm:pt-0">
                    {event.slug ? (
                      <Link
                        href={`/events/${event.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Preview
                      </Link>
                    ) : (
                      <span className="px-4 py-2 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-zinc-600 flex items-center justify-center gap-1.5 cursor-not-allowed">
                        <Eye className="w-3.5 h-3.5" /> No URL
                      </span>
                    )}

                    <ShareButton slug={event.slug} />

                    <ManageTiersButton
                      eventId={event.id}
                      eventTitle={event.title}
                      ticketTypes={event.ticket_types || []}
                    />

                    <Link
                      href={`/organizer/events/${event.id}/edit`}
                      className="px-4 py-2 rounded-full bg-white text-black hover:bg-zinc-200 transition-all text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 shadow-sm cursor-pointer"
                    >
                      Edit
                    </Link>

                    <Link
                      href={`/organizer/events/${event.id}/live`}
                      className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                    >
                      <Radio className="w-3.5 h-3.5 text-[#FF3D1F]" /> Live
                    </Link>

                    <Link
                      href={`/organizer/events/${event.id}/website`}
                      className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#FF3D1F]" /> Website
                    </Link>
                    <Link
                      href={`/organizer/events/${event.id}/embed`}
                      className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <Code2 className="w-3.5 h-3.5 text-[#FF3D1F]" /> Embed
                    </Link>
                    <Link
                      href={`/organizer/events/${event.id}/departures`}
                      className="px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <Bus className="w-3.5 h-3.5 text-[#FF3D1F]" /> Departures
                    </Link>

                    <DuplicateEventButton eventId={event.id} eventTitle={event.title} />
                    <DeleteEventButton eventId={event.id} />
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
