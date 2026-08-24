import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { notFound } from "next/navigation";
import { Calendar, MapPin, ShieldCheck, Info, Users, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";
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

  // Query ticket sales count for each tier of the event
  const { data: tickets } = await supabase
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

  // ── Waitlist: sold-out state for the whole event ──────────────────────
  const eventSoldOut = ticketTypes.every(
    (t: any) => (t.is_closed || (Number(t.capacity) > 0 && t.sold_count >= Number(t.capacity))),
  );

  return (
    <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-white flex flex-col justify-between overflow-hidden">

      {/* Pulse: record a recently-viewed impression (skip the organizer's own view). */}
      {user?.id !== event.organizer_id && <RecordView eventId={event.id} />}

      {/* Amplify: record an affiliate click when the visitor carries a ref (cookie). */}
      <RefTracker />

      {/* 1. Navigation Header */}
      <Navbar user={user} theme="light" />

      <div className="flex-1 w-full pt-16">
        {/* 2. Hero Header Image Banner */}
        <div className="relative h-[50vh] w-full overflow-hidden">
          {event.image_url || event.featured_image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img 
              src={event.image_url || event.featured_image || undefined} 
              alt={event.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className={`w-full h-full bg-[#0D0D0D]`} />
          )}
          <div className="absolute inset-0 bg-black/50" />
          
          <div data-reveal="scale" className="absolute bottom-0 left-0 w-full p-6 md:p-12 max-w-7xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="space-y-4">
                <Link 
                  href="/events" 
                  className="press inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-900/10 dark:bg-white/10 hover:bg-zinc-900/20 dark:hover:bg-white/20 text-xs font-bold text-zinc-800 dark:text-white transition-colors mb-2 uppercase tracking-wide cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Discover
                </Link>
                <div className="flex items-center gap-2 text-[#FF3D1F] font-bold text-sm uppercase tracking-widest">
                  <Calendar className="w-4 h-4" />
                  {format(startDate, "EEEE, MMMM do, yyyy")}
                </div>
                <h1 className="text-3xl md:text-5xl font-bold font-heading tracking-tight text-zinc-900 dark:text-white">{event.title}</h1>
                <div className="flex flex-wrap items-center gap-6 text-zinc-700 dark:text-zinc-300">
                  <div className="flex items-center gap-1.5 text-sm font-bold">
                    <MapPin className="w-4 h-4 text-[#FF3D1F]" />
                    {event.venue_details?.name || "Virtual Event"}
                  </div>
                  <div className="flex items-center gap-1.5 text-sm font-bold">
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
        <main className="max-w-7xl mx-auto px-6 md:px-12 py-12 grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Left Column: Details */}
          <div className="lg:col-span-2 space-y-12">
            <section data-reveal className="space-y-4">
              <h2 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">About this Event</h2>
              <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed text-base">
                {event.description || "No description provided for this event."}
              </p>
            </section>

            {/* Ticket Tiers */}
            <section data-reveal className="space-y-6">
              <h2 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">Select Tickets</h2>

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

              {ticketTypes.length > 0 ? (
                <EventDetailsClient 
                  event={{
                    id: event.id,
                    title: event.title,
                    slug: event.slug,
                    start_date: event.start_date,
                    end_date: event.end_date,
                    ticket_types: ticketTypes,
                    absorb_fees: event.absorb_fees,
                    allow_flexpay: event.allow_flexpay,
                    show_ticket_volume: event.show_ticket_volume,
                    order_min: event.order_min,
                    order_max: event.order_max,
                    registration_fields: event.registration_fields
                  }}
                  user={user ? { id: user.id, email: user.email || "" } : null} 
                />
              ) : (
                <div className="p-8 text-center text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40 rounded-2xl font-bold">
                  Tickets are not yet available for this event.
                </div>
              )}
            </section>

            {/* Organizer Info — avatar/name/bio link to the organizer's profile */}
            <section data-reveal className="p-6 flex flex-col sm:flex-row items-center gap-6 border border-zinc-200 dark:border-zinc-850 bg-white dark:bg-zinc-950/60 rounded-2xl">
              <Link
                href={`/organizers/${event.organizer_id}`}
                className="flex flex-col sm:flex-row items-center gap-6 flex-1 group min-w-0"
                aria-label="View organizer profile"
              >
                <div className="w-16 h-16 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden relative shrink-0">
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
                  <p className="text-[10px] text-[#FF3D1F] dark:text-[#FF3D1F] font-bold uppercase tracking-widest mb-1">Organized By</p>
                  <h3 className="text-lg font-bold font-heading mb-1 text-zinc-900 dark:text-white group-hover:text-[#FF3D1F] transition-colors">{event.organizer?.vendor_details?.business_name || event.organizer?.full_name}</h3>
                  <p className="text-zinc-500 text-xs line-clamp-2 leading-relaxed">{event.organizer?.vendor_details?.bio || "A verified ASIKKO organizer curation."}</p>
                  <span className="text-[11px] text-zinc-400 group-hover:text-[#FF3D1F] font-semibold mt-2 inline-flex items-center gap-1 transition-colors">
                    View organizer profile →
                  </span>
                  {organizerFollowerCount > 0 && (
                    <span className="block text-zinc-400 text-[11px] font-semibold mt-1">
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

            {/* Amplify: Become an Affiliate CTA (only when a campaign is active). */}
            {amplifyCampaign && (
              <section
                data-reveal
                className="p-6 rounded-2xl border border-[#FF3D1F]/30 bg-[#FF3D1F]/[0.04] flex flex-col sm:flex-row sm:items-center gap-5"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold text-white"
                      style={{ background: "#FF3D1F" }}
                    >
                      <Rocket className="w-3 h-3" /> ASIKKO AMPLIFY
                    </span>
                  </div>
                  <h3 className="text-lg font-bold font-heading text-zinc-900 dark:text-white">
                    Become an Affiliate — earn by promoting this event
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                    Share your link and earn{" "}
                    <span className="font-bold text-[#FF3D1F]">
                      {amplifyCampaign.commissionLabel}
                    </span>{" "}
                    on every ticket you drive.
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

          {/* Right Column: Side Card */}
          <div className="space-y-8">
            <div data-reveal className="p-6 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-850 rounded-2xl space-y-6 sticky top-24">
              <div className="space-y-4">
                <h3 className="font-bold font-heading text-lg text-zinc-900 dark:text-white">Event Details</h3>
                <div className="space-y-4">
                  <div className="flex gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#FF3D1F]/10 flex items-center justify-center shrink-0">
                      <Calendar className="w-5 h-5 text-[#FF3D1F]" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-zinc-900 dark:text-white">Date & Time</p>
                      <p className="text-zinc-500 text-xs">{format(startDate, "PPP")}</p>
                      <p className="text-zinc-500 text-xs">{format(startDate, "p")} (WAT)</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#FF3D1F]/10 flex items-center justify-center shrink-0">
                      <MapPin className="w-5 h-5 text-[#FF3D1F]" />
                    </div>
                    <div>
                      <p className="font-bold text-sm text-zinc-900 dark:text-white">Location</p>
                      <p className="text-zinc-500 text-xs">{event.venue_details?.name || "Online"}</p>
                      <p className="text-zinc-500 dark:text-zinc-650 text-[10px] mt-0.5">{event.venue_details?.address}</p>
                    </div>
                  </div>

                  {event.venue_details?.address && event.venue_details?.address.toLowerCase() !== "online" && (
                    <div className="mt-4 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 h-44 w-full relative">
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

              <div className="space-y-3 pt-6 border-t border-zinc-200 dark:border-zinc-850/60">
                <div className="flex items-center gap-2 text-xs text-zinc-500 font-bold">
                  <ShieldCheck className="w-4 h-4 text-[#FF3D1F]" />
                  Verified & Secure Transaction
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-500 font-bold">
                  <Info className="w-4 h-4 text-[#FF3D1F]" />
                  Refunds available until 48h before
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* 4. Footer Section */}
      <Footer theme="light" />

    </div>
  );
}
