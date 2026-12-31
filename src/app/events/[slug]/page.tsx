import { loadFeePercent } from "@/lib/checkout/quote";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { notFound } from "next/navigation";
import { Calendar, MapPin, ShieldCheck, Info, Users, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { eventDate, eventTime } from "@/lib/event-time";
import EventDetailsClient from "@/components/events/EventDetailsClient";
import EventLikeShare from "@/components/events/EventLikeShare";
import FollowButton from "@/components/pulse/FollowButton";
import RecordView from "@/components/pulse/RecordView";
import RefTracker from "@/components/amplify/RefTracker";
import JoinCampaignButton from "@/components/amplify/JoinCampaignButton";
import { Rocket } from "lucide-react";
import { commissionLabel } from "@/lib/referrals/marketplace";
import type { CommissionType } from "@/lib/referrals/types";
import { getTierFlexpayConfig, isFlexpayAvailableForTier } from "@/lib/flexpay/allocation";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import EventReviews from "@/components/events/EventReviews";
import WaitlistButton from "@/components/events/WaitlistButton";
import RouteLine from "@/components/transport/RouteLine";
import SmoothAnchor from "@/components/transport/SmoothAnchor";
import type { BoardDeparture } from "@/components/transport/DepartureBoard";
import { departureSalesProblem } from "@/lib/transport/departures";
import type { Metadata } from 'next';

export const generateMetadata = async ({ params }: { params: Promise<{ slug: string }> }) => {
  const resolvedParams = await params;
  const { slug } = resolvedParams;

  const supabase = await createClient();

  const { data: dbEvent } = await supabase
    .from('events')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (!dbEvent) {
    return {
      title: 'Event not found',
      description: ''
    };
  }

  // Cover image as metadata social image
  let image = dbEvent.featured_image || dbEvent.image_url || '/logo-header.png';
  if (image && !image.startsWith('http://') && !image.startsWith('https://')) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://asikko.com';
    image = `${siteUrl.replace(/\/$/, '')}/${image.replace(/^\//, '')}`;
  }

  return {
    title: dbEvent.title,
    description: dbEvent.description ?? '',
    openGraph: {
      title: dbEvent.title,
      description: dbEvent.description ?? '',
      images: [{ url: image, width: 1200, height: 630, alt: dbEvent.title }],
      type: 'website',
      url: `${process.env.NEXT_PUBLIC_SITE_URL}/events/${slug}`
    },
    twitter: {
      card: 'summary_large_image',
      title: dbEvent.title,
      description: dbEvent.description ?? '',
      images: [image]
    }
  };
};

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const supabase = await createClient();
  const { slug } = resolvedParams;

  const { data: { user } } = await supabase.auth.getUser();

  // Query dynamic DB event. The organizer profile is fetched separately via
  // the service-role client below — embedding profiles here is gated by RLS
  // ("read own profile"), so visitors would see an empty organizer card.
  const { data: dbEvent } = await supabase
    .from("events")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (!dbEvent) {
    notFound();
  }

  const event = dbEvent;

  // Public organizer card info (name/business/bio/avatar) — bypasses the
  // profiles RLS restriction, mirroring /organizers/[id].
  if (event.organizer_id) {
    const { data: organizerProfile } = await adminSupabase()
      .from("profiles")
      .select("id, full_name, avatar_url, vendor_details")
      .eq("id", event.organizer_id)
      .maybeSingle();
    if (organizerProfile) {
      event.organizer = organizerProfile;
    }
  }

  // Query initial liked state for the current user
  let initialLiked = false;
  if (user) {
    const { data: savedRecord } = await supabase
      .from("saved_events")
      .select("id")
      .eq("user_id", user.id)
      .eq("event_id", event.id)
      .maybeSingle();
    initialLiked = !!savedRecord;
  }

  // ── Pulse: organizer follow state + social proof ──────────────────────
  let organizerFollowerCount = 0;
  let organizerFollowing = false;
  if (event.organizer_id) {
    const { data: fc } = await supabase.rpc("follower_count", {
      p_organizer_id: event.organizer_id,
    });
    organizerFollowerCount = Number(fc) || 0;
    if (user) {
      const { data: isF } = await supabase.rpc("is_following", {
        p_follower: user.id,
        p_organizer: event.organizer_id,
      });
      organizerFollowing = !!isF;
    }
  }

  const startDate = new Date(event.start_date);
  const feePercent = await loadFeePercent(adminSupabase(), event);

  // Query ticket sales count for each tier of the event
  const { data: tickets } = await adminSupabase()
    .from("tickets")
    .select("ticket_type")
    .eq("event_id", event.id)
    .in("status", ["active", "used"]);

  // Per-tier FlexPay availability — computed server-side as a BOOLEAN only.
  // We never expose remaining slot counts to the client. For capped tiers we
  // query the used count via RPC; unlimited (allocation == null) or disabled
  // tiers skip the RPC.
  const ticketTypes = await Promise.all(
    (event.ticket_types || []).map(async (ticket: any) => {
      const soldCount = tickets?.filter((t: any) => {
        const tType = t.ticket_type as { name?: string } | null;
        return tType?.name === ticket.name;
      }).length || 0;

      const { enabled, allocation } = getTierFlexpayConfig(ticket, event);
      let flexpay_available = enabled;
      if (enabled && allocation != null) {
        const { data: used } = await supabase.rpc("flexpay_allocation_used", {
          p_event_id: event.id,
          p_ticket_type_name: ticket.name,
        });
        flexpay_available = isFlexpayAvailableForTier({
          enabled,
          allocation,
          used: Number(used) || 0,
        });
      }

      return {
        ...ticket,
        sold_count: soldCount,
        flexpay_available,
      };
    }),
  );

  // ── Amplify: active campaign for this event → "Become an Affiliate" CTA ──
  // Defensive: never crash the event page if the campaign lookup fails.
  let amplifyCampaign: {
    id: string;
    commissionLabel: string;
    joined: boolean;
    isOwnEvent: boolean;
  } | null = null;
  try {
    const { data: campaign } = await supabase
      .from("referral_campaigns")
      .select("id, commission_type, commission_value, status, organizer_id")
      .eq("subject_type", "event_ticket")
      .eq("subject_id", event.id)
      .eq("status", "active")
      .maybeSingle();
    if (campaign) {
      let joined = false;
      if (user) {
        const { data: membership } = await supabase
          .from("campaign_affiliates")
          .select("id")
          .eq("campaign_id", campaign.id)
          .eq("affiliate_id", user.id)
          .maybeSingle();
        joined = !!membership;
      }
      amplifyCampaign = {
        id: campaign.id as string,
        commissionLabel: commissionLabel(
          (campaign.commission_type as CommissionType) || "percentage",
          Number(campaign.commission_value) || 0,
        ),
        joined,
        isOwnEvent: campaign.organizer_id === user?.id,
      };
    }
  } catch (err) {
    console.error("⚠ amplify: event CTA campaign lookup failed:", err);
  }

  // ── Route departures: scheduled trips, each with its own seats and fares ──
  // Aggregated server-side. Seat counts are per departure, never per person.
  const isRoute = event.has_departures === true;
  let boardDepartures: BoardDeparture[] | null = null;
  if (isRoute) {
    const admin = adminSupabase();
    const nowDate = new Date();
    const { data: deps } = await admin
      .from("event_departures")
      .select("id, departs_at, boards_at, status, tiers")
      .eq("event_id", event.id)
      .eq("status", "scheduled")
      .gte("departs_at", nowDate.toISOString())
      .order("departs_at", { ascending: true })
      .limit(120);
    const depIds = (deps ?? []).map((d) => d.id as string);
    const soldByKey = new Map<string, number>();
    if (depIds.length > 0) {
      const { data: sold } = await admin
        .from("tickets")
        .select("departure_id, ticket_type")
        .in("departure_id", depIds)
        .in("status", ["active", "used"]);
      for (const t of sold ?? []) {
        const name = (t.ticket_type as { name?: string } | null)?.name ?? "";
        const key = `${t.departure_id}|${name}`;
        soldByKey.set(key, (soldByKey.get(key) ?? 0) + 1);
      }
    }
    boardDepartures = (deps ?? []).map((d) => {
      const tiers = ((d.tiers ?? []) as Array<Record<string, unknown>>).map((t) => ({
        name: String(t.name),
        description: typeof t.description === "string" ? t.description : null,
        price: Number(t.price) || 0,
        capacity: t.capacity === null || t.capacity === undefined ? null : Number(t.capacity),
        sold_count: soldByKey.get(`${d.id}|${String(t.name)}`) ?? 0,
        is_closed: t.is_closed === true,
        early_bird_price: t.early_bird_price === undefined ? null : (t.early_bird_price as number | null),
        early_bird_capacity: t.early_bird_capacity === undefined ? null : (t.early_bird_capacity as number | null),
        early_bird_until: typeof t.early_bird_until === "string" ? t.early_bird_until : null,
        flexpay_available: false,
      }));
      return {
        id: d.id as string,
        departs_at: d.departs_at as string,
        boards_at: (d.boards_at as string | null) ?? null,
        closed_reason: departureSalesProblem(event, { status: "scheduled", departs_at: d.departs_at as string }, nowDate),
        tiers,
      };
    });
  }

  // ── Waitlist: sold-out state for the whole event ──────────────────────
  // Routes show their departures instead, so the event-level sold-out check doesn't apply.
  const eventSoldOut = isRoute
    ? false
    : ticketTypes.every(
        (t: any) => (t.is_closed || (Number(t.capacity) > 0 && t.sold_count >= Number(t.capacity))),
      );
  const routeBookable = (boardDepartures ?? []).some((d) => !d.closed_reason);
  const barPrices: number[] = isRoute
    ? (boardDepartures ?? []).flatMap((d) => d.tiers.map((t) => t.price))
    : ticketTypes.map((t: { price: number | string }) => Number(t.price));

  // Structured data so search engines can show the date, place and price.
  const siteOrigin = (process.env.NEXT_PUBLIC_SITE_URL || "https://asikko.com").replace(/\/$/, "");
  const priced = barPrices.filter((n) => Number.isFinite(n));
  const hasVenue = Boolean(event.venue_details?.name && event.venue_details?.name !== "Virtual");
  const image = event.featured_image || event.image_url || null;
  const eventJsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description ? String(event.description).slice(0, 500) : undefined,
    url: `${siteOrigin}/events/${event.slug}`,
    startDate: isRoute ? (boardDepartures?.[0]?.departs_at ?? event.start_date) : event.start_date,
    endDate: event.end_date ?? undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: hasVenue
      ? "https://schema.org/OfflineEventAttendanceMode"
      : "https://schema.org/OnlineEventAttendanceMode",
    location: hasVenue
      ? {
          "@type": "Place",
          name: event.venue_details?.name,
          address: event.venue_details?.address || undefined,
        }
      : { "@type": "VirtualLocation", url: `${siteOrigin}/events/${event.slug}` },
    image: image ? [image.startsWith("http") ? image : `${siteOrigin}${image.startsWith("/") ? "" : "/"}${image}`] : undefined,
    organizer: event.organizer?.vendor_details?.business_name || event.organizer?.full_name
      ? { "@type": "Organization", name: event.organizer?.vendor_details?.business_name || event.organizer?.full_name }
      : undefined,
    offers: priced.length
      ? {
          "@type": "AggregateOffer",
          priceCurrency: "NGN",
          lowPrice: Math.min(...priced),
          highPrice: Math.max(...priced),
          offerCount: priced.length,
          availability: "https://schema.org/InStock",
          url: `${siteOrigin}/events/${event.slug}`,
        }
      : undefined,
  };

  return (
    <div className="min-h-screen bg-[#000000] text-white flex flex-col justify-between selection:bg-[#FF3D1F] selection:text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(eventJsonLd).replace(/</g, "\\u003c") }}
      />

      {/* Pulse: record a recently-viewed impression (skip the organizer's own view). */}
      {user?.id !== event.organizer_id && <RecordView eventId={event.id} />}

      {/* Amplify: record an affiliate click when the visitor carries a ref (cookie). */}
      <RefTracker />

      {/* 1. Navigation Header */}
      <Navbar user={user} theme="dark" />

      <div className="flex-1 w-full pt-16">
        {/* 2. Hero Header Image Banner */}
        <div className="relative h-[55vh] min-h-[420px] w-full overflow-hidden">
          {event.image_url || event.featured_image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img 
              src={event.image_url || event.featured_image || undefined} 
              alt={event.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-[#16181A]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-black/60 to-black/30" />
          
          <div className="absolute bottom-0 left-0 w-full p-6 md:p-12 max-w-7xl mx-auto z-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="space-y-4 max-w-3xl">
                <Link 
                  href="/events" 
                  className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition-all active:scale-95 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Discover
                </Link>
                <div className="flex items-center gap-2 text-[#FF3D1F] font-bold text-xs uppercase tracking-widest">
                  <Calendar className="w-4 h-4" />
                  {eventDate(startDate, "full")}
                </div>
                <h1 className="text-4xl md:text-6xl font-black font-heading tracking-tight text-white leading-[1.05]">{event.title}</h1>
                <div className="flex flex-wrap items-center gap-6 text-[#8D969E]">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <MapPin className="w-4 h-4 text-[#FF3D1F]" />
                    {event.venue_details?.name || "Virtual Event"}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Users className="w-4 h-4 text-[#FF3D1F]" />
                    {event.max_attendees || "Uncapped"} Capacity
                  </div>
                </div>
              </div>
              
              <EventLikeShare 
                eventId={event.id}
                eventTitle={event.title}
                eventSlug={event.slug}
                initialLiked={initialLiked}
                user={user ? { id: user.id } : null}
              />
            </div>
          </div>
        </div>

        {/* 3. Main Details Grid */}
        <main className="max-w-7xl mx-auto px-6 md:px-12 pt-12 pb-28 lg:pb-16 grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Left Column: Details */}
          <div className="lg:col-span-2 space-y-12">
            <section className="space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FF3D1F] block font-heading">
                About this Experience
              </span>
              <h2 className="text-2xl sm:text-3xl font-black font-heading text-white">Event Overview</h2>
              <p className="text-zinc-300 leading-relaxed text-base font-normal whitespace-pre-line">
                {event.description || "No description provided for this event."}
              </p>
            </section>

            {isRoute && event.route_origin && event.route_destination && (
              <RouteLine origin={event.route_origin} destination={event.route_destination} />
            )}

            {/* Ticket Tiers */}
            <section data-reveal className="space-y-6">
              <h2 id="tickets-section" className="text-2xl font-bold font-heading text-white scroll-mt-24">Select Tickets</h2>

              {/* Sold out → waitlist CTA */}
              {eventSoldOut && (
                <WaitlistButton
                  eventId={event.id}
                  eventSlug={event.slug}
                  enableWaitlist={!!event.enable_waitlist}
                  soldOut={eventSoldOut}
                  loggedIn={!!user}
                />
              )}

              {(isRoute ? boardDepartures !== null : ticketTypes.length > 0) ? (
                <EventDetailsClient 
                  departures={boardDepartures}
                  event={{
                    id: event.id,
                    title: event.title,
                    slug: event.slug,
                    start_date: event.start_date,
                    end_date: event.end_date,
                    ticket_types: ticketTypes,
                    absorb_fees: event.absorb_fees,
                    fee_percent: feePercent,
                    allow_flexpay: event.allow_flexpay,
                    show_ticket_volume: event.show_ticket_volume,
                    order_min: event.order_min,
                    order_max: event.order_max,
                    registration_fields: event.registration_fields
                  }}
                  user={user ? { id: user.id, email: user.email || "" } : null} 
                />
              ) : (
                <div className="p-8 text-center text-zinc-400 border border-dashed border-white/10 bg-white/5 rounded-2xl font-bold">
                  Tickets are not yet available for this event.
                </div>
              )}
            </section>

            {!eventSoldOut && startDate > new Date() && ticketTypes.some((t: { price: number }) => Number(t.price) > 0) && (
              <section className="flex flex-col gap-4 rounded-[20px] border border-white/10 bg-[#16181A] p-6 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <h3 className="font-heading text-lg font-bold text-white">Buying for a crowd?</h3>
                  <p className="mt-1 text-sm text-[#8D969E]">
                    Sponsor a block of tickets and share your own link so people can claim them free.
                  </p>
                </div>
                <Link
                  href={`/events/${event.slug}/sponsor`}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 px-6 text-xs font-bold text-white hover:bg-white/10"
                >
                  Sponsor tickets
                </Link>
              </section>
            )}

            {/* Organizer Info — avatar/name/bio link to the organizer's profile */}
            <section className="p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 border border-white/10 bg-[#16181A] rounded-[20px]">
              <Link
                href={`/organizers/${event.organizer_id}`}
                className="flex flex-col sm:flex-row items-center gap-6 flex-1 group min-w-0"
                aria-label="View organizer profile"
              >
                <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 overflow-hidden relative shrink-0">
                  {event.organizer?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={event.organizer.avatar_url} alt={event.organizer.full_name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xl font-bold bg-[#FF3D1F]/10 text-[#FF3D1F]">
                      {event.organizer?.full_name?.[0] || "O"}
                    </div>
                  )}
                </div>
                <div className="text-center sm:text-left">
                  <p className="text-[10px] text-[#FF3D1F] font-bold uppercase tracking-widest mb-1">Curated By</p>
                  <h3 className="text-lg font-bold font-heading mb-1 text-white group-hover:text-[#FF3D1F] transition-colors">{event.organizer?.vendor_details?.business_name || event.organizer?.full_name}</h3>
                  <p className="text-[#8D969E] text-xs line-clamp-2 leading-relaxed">{event.organizer?.vendor_details?.bio || "A verified ASIKKO organizer curation."}</p>
                  <span className="text-[11px] text-zinc-400 group-hover:text-white font-semibold mt-2 inline-flex items-center gap-1 transition-colors">
                    View organizer profile →
                  </span>
                  {organizerFollowerCount > 0 && (
                    <span className="block text-zinc-500 text-[11px] font-semibold mt-1">
                      {organizerFollowerCount.toLocaleString()} {organizerFollowerCount === 1 ? "follower" : "followers"}
                    </span>
                  )}
                </div>
              </Link>
              {event.organizer_id && (
                <div className="shrink-0">
                  <FollowButton
                    organizerId={event.organizer_id}
                    initialFollowing={organizerFollowing}
                    initialCount={organizerFollowerCount}
                    currentUserId={user?.id ?? null}
                    organizerName={event.organizer?.vendor_details?.business_name || event.organizer?.full_name || undefined}
                    size="sm"
                  />
                </div>
              )}
            </section>

            {/* Amplify: Become an Affiliate CTA */}
            {amplifyCampaign && (
              <section
                className="p-6 sm:p-8 rounded-[20px] border border-white/10 bg-[#16181A] flex flex-col sm:flex-row sm:items-center gap-6"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-extrabold text-white tracking-wider uppercase bg-[#FF3D1F]"
                    >
                      <Rocket className="w-3 h-3" /> ASIKKO AMPLIFY
                    </span>
                  </div>
                  <h3 className="text-xl font-bold font-heading text-white">
                    Become an Affiliate — earn by promoting this event
                  </h3>
                  <p className="text-sm text-[#8D969E] mt-1.5 leading-relaxed">
                    Share your custom tracking link and earn{" "}
                    <span className="font-bold text-white">
                      {amplifyCampaign.commissionLabel}
                    </span>{" "}
                    on every attendee ticket driven through your referral.
                  </p>
                </div>
                <div className="sm:w-56 shrink-0">
                  <JoinCampaignButton
                    campaignId={amplifyCampaign.id}
                    loggedIn={!!user}
                    alreadyJoined={amplifyCampaign.joined}
                    isOwnEvent={amplifyCampaign.isOwnEvent}
                  />
                </div>
              </section>
            )}

            {/* Reviews & Ratings */}
            <EventReviews eventId={event.id} currentUserId={user?.id} />
          </div>

          {/* Right Column: Sticky Info Card */}
          <div className="space-y-8">
            <div className="p-6 sm:p-8 bg-[#16181A] border border-white/10 rounded-[20px] space-y-6 sticky top-24 shadow-2xl">
              <div className="space-y-6">
                <h3 className="font-bold font-heading text-lg text-white">Event Log</h3>
                <div className="space-y-5">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4 text-[#FF3D1F]" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-white">Date & Time</p>
                      <p className="text-[#8D969E] text-xs mt-0.5">{eventDate(startDate)}</p>
                      <p className="text-[#8D969E] text-xs">{eventTime(startDate)} (WAT)</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4 text-[#FF3D1F]" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-white">Location</p>
                      <p className="text-[#8D969E] text-xs mt-0.5">{event.venue_details?.name || "Online"}</p>
                      <p className="text-zinc-500 text-[11px] mt-0.5">{event.venue_details?.address}</p>
                    </div>
                  </div>

                  {event.venue_details?.address && event.venue_details?.address.toLowerCase() !== "online" && (
                    <div className="mt-4 rounded-[16px] overflow-hidden border border-white/10 h-44 w-full relative">
                      <iframe
                        title="Event Location Map"
                        src={`https://maps.google.com/maps?q=${encodeURIComponent(event.venue_details.address)}&t=&z=14&ie=UTF8&iwloc=&output=embed`}
                        className="w-full h-full border-0 opacity-80 hover:opacity-100 transition-opacity"
                        allowFullScreen
                        loading="lazy"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3 pt-6 border-t border-white/10">
                <div className="flex items-center gap-2 text-xs text-[#8D969E] font-medium">
                  <ShieldCheck className="w-4 h-4 text-[#3D6B4A]" />
                  Cryptographic QR Pass Verified
                </div>
                <div className="flex items-center gap-2 text-xs text-[#8D969E] font-medium">
                  <Info className="w-4 h-4 text-[#FF3D1F]" />
                  {isRoute
                    ? event.cancellation_policy === "allowed"
                      ? "Cancellations allowed until the cut-off set by the operator"
                      : "This operator doesn't offer cancellations"
                    : "Refundable up to 48 hours before doors open"}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Mobile Sticky Booking Bar */}
      {!eventSoldOut && (isRoute ? routeBookable : ticketTypes.length > 0) && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#16181A]/95 backdrop-blur-xl border-t border-white/10 px-5 py-3.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] flex items-center justify-between shadow-2xl">
          <div>
            <span className="text-[10px] uppercase font-bold text-[#8D969E] tracking-wider block">
              Tickets From
            </span>
            <p className="text-xl font-black font-heading text-white">
              {(() => {
                const prices = barPrices;
                const minPrice = Math.min(...prices);
                return minPrice === 0 ? "Free" : `₦${minPrice.toLocaleString()}`;
              })()}
            </p>
          </div>
          <SmoothAnchor
            targetId="tickets-section"
            className="px-6 py-3 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-xs uppercase tracking-wider transition-all active:scale-95 shadow-md shadow-[#FF3D1F]/25 cursor-pointer touch-target"
          >
            Get Tickets
          </SmoothAnchor>
        </div>
      )}

      {/* 4. Stark Black Revolut Footer */}
      <Footer theme="dark" />

    </div>
  );
}
