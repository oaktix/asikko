import { Search, MapPin, SlidersHorizontal, Grid, List as ListIcon, Calendar, Ticket } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { format } from "date-fns";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import SpotlightCard from "@/components/ui/SpotlightCard";
import type { Metadata } from "next";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "Discover Events – ASIKKO",
  description: "Explore live events, concerts, festivals, and more across Nigeria.",
  openGraph: {
    title: "Discover Events – ASIKKO",
    description: "Explore live events, concerts, festivals, and more across Nigeria.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "Discover Events – ASIKKO",
    description: "Explore live events, concerts, festivals, and more across Nigeria.",
    images: ["/logo-header.png"],
  },
});

export default async function DiscoverEvents({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; query?: string }>;
}) {
  const resolvedParams = await searchParams;
  const categoryFilter = resolvedParams.category || "All";
  const searchFilter = resolvedParams.query || "";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Fetch live published events from Supabase with column projection and database-level filters
  const nowIso = new Date().toISOString();
  let query = supabase
    .from("events")
    .select(
      "id, title, slug, description, category, start_date, end_date, image_url, featured_image, location, venue_details, allow_flexpay, ticket_types, price_naira"
    )
    .eq("status", "published")
    .or(`end_date.gte.${nowIso},and(end_date.is.null,start_date.gte.${nowIso})`)
    .order("start_date", { ascending: true })
    .limit(100);

  if (categoryFilter !== "All") {
    query = query.eq("category", categoryFilter);
  }

  if (searchFilter) {
    const cleanSearch = searchFilter.trim();
    query = query.or(`title.ilike.%${cleanSearch}%,description.ilike.%${cleanSearch}%,location.ilike.%${cleanSearch}%`);
  }

  const { data: dbEvents } = await query;
  const allEventsCombined = dbEvents || [];

  // Fine-grained fallback filter (e.g. for JSONB venue_details)
  const filteredEvents = allEventsCombined.filter((event) => {
    if (searchFilter) {
      const q = searchFilter.toLowerCase();
      const titleMatches = event.title?.toLowerCase().includes(q);
      const descMatches = event.description?.toLowerCase().includes(q);
      const locMatches = (event.location || event.venue_details?.name)?.toLowerCase().includes(q);
      return titleMatches || descMatches || locMatches;
    }
    return true;
  });

  const categories = [
    "All",
    "Concerts",
    "Conferences",
    "Festivals",
    "Sports",
    "Theatre",
    "Comedy",
    "Workshops",
    "Parties",
  ];

  return (
    <div className="min-h-screen bg-[#000000] text-white flex flex-col justify-between selection:bg-[#FF3D1F] selection:text-white">
      {/* 1. Global Floating Pill Header */}
      <Navbar user={user} theme="dark" />

      {/* 2. Main Discovery Catalogue */}
      <main className="flex-1 max-w-7xl mx-auto w-full pt-32 pb-24 px-6 md:px-12">
        <div className="space-y-10">
          {/* Header Row */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#FF3D1F] block mb-2 font-heading">
                Live Experiences
              </span>
              <h1 className="text-4xl sm:text-6xl font-black font-heading tracking-tight text-white mb-3">
                Discover Events
              </h1>
              <p className="text-[#8D969E] text-base max-w-xl">
                Explore concerts, festivals, conferences, and culture happening across Nigeria.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                aria-label="Switch to map view"
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-xs font-bold text-zinc-300 active:scale-95 cursor-pointer min-h-[44px]"
              >
                <MapPin className="w-3.5 h-3.5 text-[#FF3D1F]" /> Map View
              </button>
              <div className="flex p-1 bg-white/5 rounded-full border border-white/10 min-h-[44px] items-center">
                <button
                  aria-label="Grid view"
                  className="w-9 h-9 rounded-full bg-white text-black shadow-md cursor-pointer flex items-center justify-center"
                >
                  <Grid className="w-4 h-4" />
                </button>
                <button
                  aria-label="List view"
                  className="w-9 h-9 rounded-full text-zinc-400 hover:text-white cursor-pointer transition-colors flex items-center justify-center"
                >
                  <ListIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 3. Revolut High-Contrast Search & Filter Pill Dock */}
          <form
            method="GET"
            action="/events"
            className="p-2 sm:p-2.5 bg-[#16181A] border border-white/10 rounded-[24px] sm:rounded-full flex flex-col lg:flex-row items-center gap-2 shadow-2xl"
          >
            <div className="flex-1 w-full flex items-center gap-3 px-5 py-3">
              <Search className="w-5 h-5 text-white/50 shrink-0" />
              <input
                name="query"
                type="text"
                defaultValue={searchFilter}
                placeholder="Search by keyword, artist, or event..."
                className="bg-transparent border-none outline-none w-full text-white placeholder:text-zinc-400 text-sm font-medium focus:ring-0"
              />
            </div>

            <div className="w-full lg:w-48 flex items-center gap-2 px-4 py-2.5 bg-white/5 border border-white/10 rounded-full">
              <MapPin className="w-4 h-4 text-[#FF3D1F] shrink-0" />
              <select
                aria-label="Filter by location"
                title="Location"
                className="bg-transparent border-none outline-none w-full text-white text-xs font-semibold cursor-pointer"
              >
                <option value="all" className="bg-[#16181A] text-white">
                  All Locations
                </option>
                <option value="lagos" className="bg-[#16181A] text-white">
                  Lagos, NG
                </option>
                <option value="abuja" className="bg-[#16181A] text-white">
                  Abuja, NG
                </option>
                <option value="calabar" className="bg-[#16181A] text-white">
                  Calabar, NG
                </option>
              </select>
            </div>

            <div className="w-full lg:w-48 flex items-center gap-2 px-4 py-2.5 bg-white/5 border border-white/10 rounded-full">
              <Calendar className="w-4 h-4 text-[#FF3D1F] shrink-0" />
              <select
                aria-label="Filter by date"
                title="Date"
                className="bg-transparent border-none outline-none w-full text-white text-xs font-semibold cursor-pointer"
              >
                <option value="all" className="bg-[#16181A] text-white">
                  Any Date
                </option>
                <option value="today" className="bg-[#16181A] text-white">
                  Today
                </option>
                <option value="weekend" className="bg-[#16181A] text-white">
                  This Weekend
                </option>
                <option value="month" className="bg-[#16181A] text-white">
                  This Month
                </option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full lg:w-auto flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.97] cursor-pointer shadow-md min-h-[44px]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Apply Filters
            </button>
          </form>

          {/* 4. Scrollable Category Rail */}
          <div className="flex items-center gap-2.5 overflow-x-auto pb-2 scrollbar-hide">
            {categories.map((cat) => {
              const isActive = categoryFilter === cat;
              return (
                <Link
                  href={cat === "All" ? "/events" : `/events?category=${cat}`}
                  key={cat}
                  className={`px-5 py-2 rounded-full border text-xs font-bold whitespace-nowrap transition-all duration-150 active:scale-95 min-h-[40px] inline-flex items-center ${
                    isActive
                      ? "bg-white text-black border-white shadow-md"
                      : "bg-white/5 border-white/10 text-zinc-300 hover:text-white hover:bg-white/10"
                  }`}
                >
                  {cat}
                </Link>
              );
            })}
          </div>

          {/* 5. Events 3-Up Grid with SpotlightCard Luminance */}
          {filteredEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
              {filteredEvents.map((event) => {
                const date = event.start_date ? new Date(event.start_date) : null;
                const formattedDate = date ? format(date, "MMM d • h:mm a") : "Coming Soon";

                const hasFlexPay =
                  event.allow_flexpay !== false &&
                  (event.ticket_types || []).some(
                    (tier: { price?: number | string | null; flexpay_enabled?: boolean | null }) =>
                      tier.flexpay_enabled !== false && Number(tier.price) > 0
                  );

                return (
                  <Link
                    key={event.id}
                    href={event.slug ? `/events/${event.slug}` : "#"}
                    className="block group"
                  >
                    <SpotlightCard theme="dark" className="overflow-hidden h-full flex flex-col justify-between transition-all duration-300 bg-[#16181A] border-white/10 text-white">
                      <div>
                        {/* Event Cover Banner */}
                        <div className="h-52 relative overflow-hidden bg-black border-b border-white/10">
                          {event.image_url || event.featured_image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={event.image_url || event.featured_image}
                              alt={event.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="absolute inset-0 bg-black flex items-center justify-center p-6 group-hover:scale-105 transition-transform duration-500">
                              <Ticket className="w-12 h-12 text-zinc-700" />
                            </div>
                          )}

                          <span className="absolute top-3.5 left-3.5 bg-black/75 backdrop-blur-md text-white text-[10px] uppercase font-bold tracking-wider px-3 py-1 rounded-full border border-white/10 shadow-sm">
                            {event.category}
                          </span>

                          {hasFlexPay && (
                            <span
                              title="Reserve with just 30% upfront on Asikko FlexPay."
                              className="absolute top-3.5 right-3.5 bg-[#FF3D1F] text-white text-[10px] uppercase font-extrabold tracking-wider px-3 py-1 rounded-full shadow-md"
                            >
                              FlexPay 30%
                            </span>
                          )}
                        </div>

                        {/* Event Details */}
                        <div className="p-6">
                          <div className="flex items-center gap-2 text-[#FF3D1F] text-xs font-bold mb-2">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{formattedDate}</span>
                          </div>
                          <h3 className="text-xl font-bold mb-2 font-heading text-white group-hover:text-[#FF3D1F] transition-colors line-clamp-1">
                            {event.title}
                          </h3>
                          <div className="flex items-center gap-1.5 text-[#8D969E] text-xs mb-3">
                            <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                            <span className="line-clamp-1">
                              {event.location || event.venue_details?.name || "Virtual Venue"}
                            </span>
                          </div>
                          <p className="text-zinc-400 text-xs line-clamp-2 leading-relaxed">
                            {event.description}
                          </p>
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="p-6 pt-4 border-t border-white/10 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-[#8D969E] font-bold block uppercase tracking-wider">
                            Tickets from
                          </span>
                          <span className="text-lg font-black text-white font-heading">
                            {(() => {
                              const price = Number(
                                event.price_naira || event.ticket_types?.[0]?.price || 0
                              );
                              return price === 0 ? "Free" : `₦${price.toLocaleString()}`;
                            })()}
                          </span>
                        </div>
                        <span className="px-5 py-2.5 rounded-full bg-white text-black group-hover:bg-[#FF3D1F] group-hover:text-white transition-all font-bold text-xs shadow-md">
                          Book Tickets
                        </span>
                      </div>
                    </SpotlightCard>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="py-24 text-center border border-white/10 rounded-[20px] bg-[#16181A]">
              <Ticket className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
              <p className="text-white text-base font-bold">No events found matching your filter.</p>
              <p className="text-[#8D969E] text-sm mt-1">Try switching categories or clearing search keywords.</p>
              <Link
                href="/events"
                className="mt-6 inline-flex px-6 py-2.5 rounded-full bg-white text-black font-bold text-xs hover:bg-zinc-200 transition-all"
              >
                Reset Filters
              </Link>
            </div>
          )}
        </div>
      </main>

      {/* 6. Stark Black Revolut Footer */}
      <Footer theme="dark" />
    </div>
  );
}
