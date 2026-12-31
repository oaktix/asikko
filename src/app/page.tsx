import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import LatestEventsCarousel from "@/components/events/LatestEventsCarousel";
import HomepageProfessionalsSection from "@/components/professionals/HomepageProfessionalsSection";
import { getFeaturedByCategory } from "@/lib/professionals/queries";
import ForYouSection from "@/components/pulse/ForYouSection";
import FromOrganizersYouFollowSection from "@/components/pulse/FromOrganizersYouFollowSection";
import RecentlyViewedSection from "@/components/pulse/RecentlyViewedSection";
import SavedForLaterSection from "@/components/pulse/SavedForLaterSection";
import { getMarketplaceCampaigns } from "@/lib/referrals/marketplace";
import CampaignCard from "@/components/amplify/CampaignCard";
import Link from "next/link";
import HeroLiveStageBackground from "@/components/home/HeroLiveStageBackground";
import { resolvePlatformFeePercent } from "@/lib/fees";
import {
  HiMagnifyingGlass,
  HiArrowRight,
  HiTicket,
  HiShieldCheck,
  HiBolt,
  HiSparkles,
  HiRocketLaunch,
  HiUserGroup,
  HiPaperAirplane,
  HiShare,
  HiCheckBadge,
} from "react-icons/hi2";
import ShimmerBadge from "@/components/ui/ShimmerBadge";
import SpotlightCard from "@/components/ui/SpotlightCard";
import type { Metadata } from "next";

const HOME_TITLE = "ASIKKO — The ticketing OS for Africa";
const HOME_DESCRIPTION =
  "Sell and buy tickets for concerts, festivals, conferences, daily transport routes and more. Checkout, QR passes, check-in and websites, all on one platform.";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: "/",
    siteName: "ASIKKO",
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: ["/logo-header.png"],
  },
});

/** Structured data: who ASIKKO is, and that people can search the catalogue. */
const HOME_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://asikko.com/#organization",
      name: "ASIKKO",
      url: "https://asikko.com",
      logo: "https://asikko.com/logo-header.png",
      description: HOME_DESCRIPTION,
      areaServed: "Africa",
      email: "hello@asikko.com",
    },
    {
      "@type": "WebSite",
      "@id": "https://asikko.com/#website",
      url: "https://asikko.com",
      name: "ASIKKO",
      publisher: { "@id": "https://asikko.com/#organization" },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: "https://asikko.com/events?q={search_term_string}" },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Live global platform fee
  const { data: markupRow } = await supabase
    .from("system_configurations")
    .select("value")
    .eq("key", "platform_markup")
    .maybeSingle();
  const markupConfig = (markupRow?.value ?? null) as {
    percentage?: number;
    zero_fee_mode?: boolean;
  } | null;
  const platformFeePercent = resolvePlatformFeePercent(null, markupConfig);
  const zeroFeeActive = markupConfig?.zero_fee_mode === true;

  // Fetch all published events
  const { data: dbEvents } = await supabase
    .from("events")
    .select("*")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  // Fetch featured professionals
  const professionalsCategoryGroups = await getFeaturedByCategory(4);

  // Fetch marketplace amplify campaigns
  const amplifyCampaigns = (await getMarketplaceCampaigns(60))
    .sort((a, b) => b.earningPotential - a.earningPotential)
    .slice(0, 6);

  let amplifyJoinedIds: string[] = [];
  let amplifyOwnIds: string[] = [];
  if (user && amplifyCampaigns.length > 0) {
    const ids = amplifyCampaigns.map((c) => c.campaignId);
    const { data: memberships } = await supabase
      .from("campaign_affiliates")
      .select("campaign_id")
      .eq("affiliate_id", user.id)
      .in("campaign_id", ids);
    amplifyJoinedIds = (memberships ?? []).map((m) => m.campaign_id as string);
    amplifyOwnIds = amplifyCampaigns
      .filter((c) => c.organizerId === user.id)
      .map((c) => c.campaignId);
  }

  const allEvents = dbEvents || [];
  const thresholdTime = new Date(Date.now() - 3 * 60 * 60 * 1000).getTime();

  const activeEvents = allEvents.filter((e) => {
    const end = e.end_date ? new Date(e.end_date).getTime() : new Date(e.start_date).getTime();
    return end >= thresholdTime;
  });

  const pastEvents = allEvents.filter((e) => {
    const end = e.end_date ? new Date(e.end_date).getTime() : new Date(e.start_date).getTime();
    return end < thresholdTime;
  });

  const carouselEvents = activeEvents.slice(0, 6);
  const archiveEvents = pastEvents.slice(0, 4);

  // Dynamic Category Counts
  const { data: allCategoriesData } = await supabase
    .from("events")
    .select("category")
    .is("deleted_at", null);

  const categoryCounts: Record<string, number> = {};
  if (allCategoriesData) {
    allCategoriesData.forEach((event) => {
      const cat = event.category || "Other";
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });
  }

  const defaultCategories = [
    { label: "Concerts", emoji: "🎤" },
    { label: "Conferences", emoji: "🎯" },
    { label: "Festivals", emoji: "🎉" },
    { label: "Sports", emoji: "⚽" },
    { label: "Theatre", emoji: "🎭" },
    { label: "Comedy", emoji: "😂" },
    { label: "Workshops", emoji: "🛠️" },
    { label: "Parties", emoji: "🥳" },
  ];

  const homepageCategories = defaultCategories.map((cat) => {
    const count = categoryCounts[cat.label] || 0;
    return {
      ...cat,
      count: `${count} ${count === 1 ? "event" : "events"}`,
    };
  });

  return (
    <div className="flex flex-col min-h-screen bg-[#000000] text-zinc-900 antialiased selection:bg-[#FF3D1F] selection:text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(HOME_JSON_LD).replace(/</g, "\\u003c") }}
      />
      {/* 1. Global Floating Pill Header */}
      <Navbar user={user} theme="dark" />

      {/* Main Experience */}
      <main className="flex-1 flex flex-col pt-16">
        {/* ========================================================================= */}
        {/* BAND 1: Stark Black Flagship Hero (#000000)                               */}
        {/* ========================================================================= */}
        <section className="relative w-full overflow-hidden bg-[#000000] pt-24 pb-28 md:pt-36 md:pb-40 px-6 md:px-12 flex flex-col items-center justify-center">
          {/* Concert Stage Light & Particle Background */}
          <HeroLiveStageBackground />

          <div className="relative z-10 w-full max-w-5xl flex flex-col items-center text-center">
            {/* Revolut Traveling Shimmer Lightbeam Badge */}
            <div className="mb-8">
              <ShimmerBadge variant="flame" size="md">
                <span className="flex items-center gap-1.5">
                  <HiSparkles className="w-3.5 h-3.5 text-[#F0C040]" />
                  <span>The ticketing OS for Africa</span>
                </span>
              </ShimmerBadge>
            </div>

            {/* Revolut Display Flagship Headline */}
            <h1 className="text-5xl sm:text-7xl md:text-8xl lg:text-9xl font-black font-heading tracking-tight leading-[0.96] mb-8 text-white max-w-4xl">
              Every ticket,
              <br />
              <span className="text-[#FF3D1F]">one operating system.</span>
            </h1>

            {/* Editorial Subtitle with Muted Revolut Luminance */}
            <p className="text-base sm:text-xl text-[#8D969E] max-w-2xl mb-12 font-normal leading-relaxed">
              Sell tickets for events, sell seats on daily transport routes, and put it all on your own website. Checkout, QR passes and check-in in one place.
            </p>

            {/* Revolut Floating Search Pill Dock */}
            <form
              action="/events"
              method="GET"
              className="w-full max-w-2xl bg-white/10 hover:bg-white/[0.14] focus-within:bg-white/[0.16] backdrop-blur-2xl border border-white/15 focus-within:border-white/30 transition-all rounded-full p-2 flex flex-col sm:flex-row items-center gap-2 shadow-2xl shadow-black/60"
            >
              <div className="flex-1 flex items-center gap-3 px-5 py-3 w-full">
                <HiMagnifyingGlass className="w-5 h-5 text-white/70 shrink-0" />
                <input
                  type="text"
                  name="q"
                  placeholder="Search events, routes, venues..."
                  className="bg-transparent border-none outline-none w-full text-white placeholder:text-white/50 text-sm font-medium focus:ring-0"
                />
              </div>
              <button
                type="submit"
                className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-sm tracking-tight transition-all active:scale-[0.97] flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                Search
              </button>
            </form>

            {/* FlexPay Teaser Pill */}
            <Link
              href="/flexpay"
              className="mt-8 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 transition-all text-xs text-zinc-300 font-medium group"
            >
              <span className="inline-block w-2 h-2 rounded-full bg-[#FF3D1F]" />
              <span>Reserve with just</span>
              <span className="text-[#F0C040] font-bold">30% upfront</span>
              <span>on Asikko FlexPay</span>
              <HiArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:translate-x-0.5 group-hover:text-white transition-all" />
            </Link>

            {/* Micro Feature Indicators with 1px Hairlines */}
            <div className="flex flex-wrap items-center justify-center gap-8 mt-12 text-xs font-semibold text-[#8D969E] tracking-wide">
              <span className="flex items-center gap-2">
                <HiShieldCheck className="w-4 h-4 text-[#3D6B4A]" /> Bank-Grade Security
              </span>
              <span className="flex items-center gap-2">
                <HiBolt className="w-4 h-4 text-[#FF3D1F]" /> Instant QR Delivery
              </span>
              <span className="flex items-center gap-2">
                <HiCheckBadge className="w-4 h-4 text-[#F0C040]" /> Zero Hidden Fees
              </span>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* BAND 2: Panda Ivory Catalogue (#F5F0E8)                                   */}
        {/* ========================================================================= */}
        {/* ONE OS: the three kinds of ticket Asikko sells, each with its own door. */}
        <section className="w-full bg-[#0B0C0D] text-white border-t border-white/10 py-20 px-6 md:px-12">
          <div className="max-w-6xl mx-auto">
            <div className="mb-12 max-w-2xl">
              <span className="text-xs font-bold font-heading uppercase tracking-wider text-[#F0C040] mb-2 block">
                One platform
              </span>
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black font-heading tracking-tight text-white">
                Built for every kind of ticket.
              </h2>
              <p className="text-[#8D969E] text-base mt-3 leading-relaxed">
                Events, scheduled transport and your own website share one checkout, one QR pass and one check-in.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                ["/events", "Events", "Concerts, festivals, conferences and workshops. Tiers, early bird, group orders and FlexPay installments."],
                ["/features/transport-routes", "Transport websites", "Put your route online with a live departure board, seats and fares per trip, and a boarding pass for every passenger."],
                ["/features/event-websites", "Your own website", "Sell on your site with two lines of HTML, or publish a full event or route website. Checkout stays on ASIKKO."],
              ].map(([href, title, text]) => (
                <Link key={href} href={href} className="group rounded-[20px] border border-white/10 bg-[#16181A] p-7 transition-colors hover:border-[#F0C040]/40">
                  <span className="block font-heading text-xl font-extrabold text-white group-hover:text-[#F0C040]">{title}</span>
                  <span className="mt-3 block text-sm leading-relaxed text-zinc-300">{text}</span>
                  <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-white">
                    Explore <HiArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="w-full bg-[#F5F0E8] text-zinc-900 border-t border-black/[0.08] py-20 px-6 md:px-12">
          <div className="max-w-6xl mx-auto flex flex-col items-center">
            {/* FlexPay Hero Banner Card */}
            <div className="w-full mb-20">
              <div className="rounded-[20px] bg-white border border-black/[0.08] p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm hover:border-black/15 transition-all">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 flex items-center justify-center shrink-0">
                    <span className="text-xl">🎟️</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-black font-heading uppercase tracking-wider text-[#FF3D1F]">
                        Asikko FlexPay
                      </span>
                      <span className="inline-block w-1 h-1 rounded-full bg-zinc-300" />
                      <span className="text-xs font-semibold text-zinc-500">Pay in 3 Installments</span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-bold font-heading text-zinc-900">
                      Reserve Now. Pay Your Way.
                    </h3>
                    <p className="text-sm text-zinc-600 mt-1 max-w-2xl leading-relaxed">
                      Spread the cost, keep the seat. Lock in eligible tickets with just 30% upfront and finish paying before the doors open — zero interest, zero stress.
                    </p>
                  </div>
                </div>
                <Link
                  href="/flexpay"
                  className="shrink-0 inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-sm transition-all active:scale-[0.98] shadow-md shadow-[#FF3D1F]/20"
                >
                  Explore FlexPay
                </Link>
              </div>
            </div>

            {/* Asikko Pulse — Personalized Sections for Logged-In Fans */}
            {user && (
              <div className="w-full mb-16 space-y-12">
                <ForYouSection userId={user.id} />
                <FromOrganizersYouFollowSection userId={user.id} />
                <RecentlyViewedSection userId={user.id} />
                <SavedForLaterSection userId={user.id} />
              </div>
            )}

            {/* Browse by Category Rail */}
            <div className="w-full mb-24">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10">
                <div>
                  <span className="text-xs font-bold font-heading uppercase tracking-wider text-[#FF3D1F] mb-1.5 block">
                    Find your ticket
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-black font-heading text-black tracking-tight">
                    Browse events by category
                  </h2>
                </div>
                <p className="text-zinc-500 text-sm mt-2 sm:mt-0 font-medium">
                  Whatever moves you, it&apos;s here. Looking for a ride? See transport routes too.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {homepageCategories.map((cat, i) => (
                  <Link
                    href={`/events?category=${encodeURIComponent(cat.label)}`}
                    key={i}
                    className="group bg-white border border-black/[0.08] hover:border-[#FF3D1F]/40 rounded-[20px] p-6 text-center transition-all duration-200 hover:shadow-md hover:scale-[1.02] flex flex-col items-center justify-center"
                  >
                    <div className="text-3xl mb-3 group-hover:scale-110 transition-transform">
                      {cat.emoji}
                    </div>
                    <h4 className="font-bold text-sm text-zinc-900 group-hover:text-[#FF3D1F] transition-colors">
                      {cat.label}
                    </h4>
                    <span className="text-[11px] text-zinc-400 font-semibold block mt-1">
                      {cat.count}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Trending Now / Featured Events Carousel */}
            <div className="w-full mb-12">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8">
                <div>
                  <span className="text-xs font-bold font-heading uppercase tracking-wider text-[#FF3D1F] mb-1.5 block">
                    Coming up
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-black font-heading text-black tracking-tight">
                    On sale now
                  </h2>
                </div>
                <Link
                  href="/events"
                  className="flex items-center gap-1.5 text-black hover:text-[#FF3D1F] transition-colors font-bold text-sm mt-3 sm:mt-0 group"
                >
                  View all events
                  <HiArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>

              {carouselEvents.length > 0 ? (
                <div className="flex flex-col items-center">
                  <div className="w-full mb-10">
                    <LatestEventsCarousel events={carouselEvents} />
                  </div>
                  <Link
                    href="/events"
                    className="px-8 py-3.5 rounded-full bg-black hover:bg-zinc-800 text-white font-bold text-sm transition-all active:scale-[0.98] flex items-center gap-2 group cursor-pointer shadow-lg"
                  >
                    Explore all listings
                    <HiArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Link>
                </div>
              ) : (
                <div className="w-full text-center py-20 px-6 bg-white border border-black/[0.08] rounded-[20px] shadow-sm">
                  <HiTicket className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
                  <h3 className="text-lg font-bold text-zinc-900">Nothing on sale yet.</h3>
                  <p className="text-zinc-500 text-sm mt-1 max-w-sm mx-auto">
                    Check back soon, or become an organizer and put your first event or route on sale.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* BAND 3: Pitch-Black Elevated Band (#000000 - FlexPay & Amplify Engine)   */}
        {/* ========================================================================= */}
        <section className="w-full bg-[#000000] text-white py-24 sm:py-32 px-6 md:px-12 border-t border-white/10">
          <div className="max-w-6xl mx-auto flex flex-col items-center">
            {/* Band Headline */}
            <div className="text-center mb-16 max-w-3xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#FF3D1F] text-xs font-bold uppercase tracking-wider mb-4">
                <HiSparkles className="w-3.5 h-3.5" /> High-Utility Engine
              </span>
              <h2 className="text-4xl sm:text-5xl md:text-6xl font-black font-heading tracking-tight text-white mb-4">
                Engineered to keep you moving.
              </h2>
              <p className="text-zinc-300 text-base sm:text-lg">
                Three modern ways Asikko removes ticket friction for you and everyone travelling or attending with you.
              </p>
            </div>

            {/* 3-Up Feature Grid with SpotlightCard Luminance */}
            <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-6 mb-24">
              {/* Group Orders */}
              <SpotlightCard theme="dark" className="p-8 flex flex-col justify-between bg-[#16181A] border-white/10 text-white">
                <div>
                  <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[#FF3D1F] mb-6">
                    <HiUserGroup className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold font-heading text-white mb-3">
                    Buy as a group. Everyone pays their share.
                  </h3>
                  <p className="text-sm text-zinc-300 leading-relaxed font-normal">
                    One reservation for your entire crew. Split the cost evenly or set custom amounts. Each member pays securely through their own link — tickets arrive instantly when everyone finishes.
                  </p>
                </div>
                <Link
                  href="/features/group-orders"
                  className="mt-8 inline-flex items-center gap-1.5 text-white hover:text-[#FF3D1F] transition-colors font-bold text-sm group min-h-[44px]"
                >
                  Learn how it works{" "}
                  <HiArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </SpotlightCard>

              {/* Ticket Transfers */}
              <SpotlightCard theme="dark" className="p-8 flex flex-col justify-between bg-[#16181A] border-white/10 text-white">
                <div>
                  <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[#FF3D1F] mb-6">
                    <HiPaperAirplane className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold font-heading text-white mb-3">
                    Plans changed? Pass your ticket on.
                  </h3>
                  <p className="text-sm text-zinc-300 leading-relaxed font-normal">
                    Hand your ticket to a friend in two taps. They accept through a cryptographic invite link and the ticket — new QR code and all — is theirs instantly. Never let an empty seat happen.
                  </p>
                </div>
                <Link
                  href="/features/ticket-transfers"
                  className="mt-8 inline-flex items-center gap-1.5 text-white hover:text-[#FF3D1F] transition-colors font-bold text-sm group min-h-[44px]"
                >
                  Learn about transfers{" "}
                  <HiArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </SpotlightCard>

              {/* FlexPay Chip-In */}
              <SpotlightCard theme="dark" className="p-8 flex flex-col justify-between bg-[#16181A] border-white/10 text-white">
                <div>
                  <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[#FF3D1F] mb-6">
                    <HiShare className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold font-heading text-white mb-3">
                    Let someone chip in toward your ticket.
                  </h3>
                  <p className="text-sm text-zinc-300 leading-relaxed font-normal">
                    With FlexPay Chip-In, share a link and let family or friends contribute to your installment balance — any amount, no account needed for them. Pure communal joy.
                  </p>
                </div>
                <Link
                  href="/features/flexpay-chip-in"
                  className="mt-8 inline-flex items-center gap-1.5 text-white hover:text-[#FF3D1F] transition-colors font-bold text-sm group min-h-[44px]"
                >
                  Learn about Chip-In{" "}
                  <HiArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </SpotlightCard>
            </div>

            {/* Newer features, each with its own explainer page */}
            <div className="mb-24 grid w-full gap-x-10 md:grid-cols-2">
              {[
                ["/features/sponsored-tickets", "Sponsored Tickets", "Pay for a block of tickets, then share one link so people can claim them free."],
                ["/features/transport-routes", "Transport Websites", "A website for your coach, shuttle or ferry, with live departures and a boarding pass for every passenger."],
                ["/features/event-websites", "Event Websites", "Build a website for your event or route without code, with tickets built in."],
                ["/features/website-embed", "Website Embed", "Sell tickets on the site you already have with two lines of HTML."],
                ["/features/ai-flyer", "AI Flyer Import", "Upload your flyer and let AI fill in the event form."],
              ].map(([href, title, text]) => (
                <Link key={href} href={href} className="group flex items-center gap-5 border-t border-white/10 py-6">
                  <span className="flex-1">
                    <span className="block font-heading text-lg font-bold text-white group-hover:text-[#FF3D1F]">{title}</span>
                    <span className="mt-1 block text-sm text-zinc-300">{text}</span>
                  </span>
                  <HiArrowRight className="h-5 w-5 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-1" />
                </Link>
              ))}
            </div>

            {/* Asikko Amplify Marketplace Section (Earn by Sharing) */}
            {amplifyCampaigns.length > 0 && (
              <div className="w-full">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#FF3D1F] text-xs font-bold uppercase tracking-wide mb-2">
                      <HiRocketLaunch className="w-3.5 h-3.5" /> Asikko Amplify
                    </span>
                    <h2 className="text-3xl sm:text-4xl font-black font-heading text-white tracking-tight">
                      Earn with every ticket you inspire.
                    </h2>
                    <p className="text-[#8D969E] text-sm mt-1.5">
                      Share the events and routes you love and earn real cash on every ticket holder you bring through the door.
                    </p>
                  </div>
                  <Link
                    href="/amplify"
                    className="flex items-center gap-1.5 text-white hover:text-[#FF3D1F] transition-colors font-bold text-sm mt-4 sm:mt-0 group"
                  >
                    Browse all campaigns{" "}
                    <HiArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {amplifyCampaigns.map((card) => (
                    <CampaignCard
                      key={card.campaignId}
                      card={card}
                      loggedIn={!!user}
                      joined={amplifyJoinedIds.includes(card.campaignId)}
                      isOwnEvent={amplifyOwnIds.includes(card.campaignId)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ========================================================================= */}
        {/* BAND 4: Cream / Ivory Marketplace Band (#F5F0E8 - Organizers & Pros)     */}
        {/* ========================================================================= */}
        <section className="w-full bg-[#F5F0E8] text-zinc-900 border-t border-black/[0.08] py-24 px-6 md:px-12">
          <div className="max-w-6xl mx-auto flex flex-col items-center">
            {/* For Event Organisers Section */}
            <div className="w-full mb-24">
              <div className="rounded-[20px] bg-white border border-black/[0.08] p-8 md:p-12 grid grid-cols-1 lg:grid-cols-5 gap-10 items-center shadow-sm">
                <div className="lg:col-span-3 space-y-6">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/5 border border-black/10 text-xs font-bold text-zinc-800 uppercase tracking-wide">
                  For organizers
                </span>
                  <h2 className="text-3xl sm:text-4xl md:text-5xl font-black font-heading text-black tracking-tight leading-tight">
                    Sell tickets in minutes. Get paid after your event.
                  </h2>
                  <p className="text-zinc-600 text-base leading-relaxed max-w-lg">
                    Sell event tickets or transport seats in minutes. Set up an event or a daily route, configure tiers or fares, and start selling across Nigeria. Request your money when your event ends or your trip departs, and it reaches your bank within 24 hours. QR scanning at the gate, and full financial telemetry from one workspace.
                  </p>

                  <div className="flex flex-wrap gap-4 pt-2">
                    <Link
                      href="/signup"
                      className="px-8 py-3.5 rounded-full bg-black hover:bg-zinc-800 text-white font-bold text-sm transition-all active:scale-[0.98] shadow-md cursor-pointer"
                    >
                      Start selling
                    </Link>
                    <Link
                      href="/login"
                      className="px-8 py-3.5 rounded-full border border-black/20 hover:border-black text-black font-bold text-sm transition-all cursor-pointer"
                    >
                      Organiser login
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-2 grid grid-cols-2 gap-4">
                  {zeroFeeActive && (
                    <div className="col-span-2 rounded-[20px] border border-bamboo-500/40 bg-bamboo-500/10 px-5 py-4 text-center">
                      <p className="text-sm font-bold font-heading text-bamboo-700">
                        Zero fees, all vibes.
                      </p>
                      <p className="mt-1 text-xs text-zinc-600 leading-relaxed">
                        For now, we&apos;re taking ₦0 from your ticket sales. Every single naira stays exactly where it belongs: with you.
                      </p>
                    </div>
                  )}
                  {[
                    { title: "0%", desc: "Setup fees" },
                    {
                      title: zeroFeeActive ? "₦0" : `${platformFeePercent}%`,
                      desc: zeroFeeActive ? "Platform fee · our gift" : "Platform fee",
                    },
                    { title: "24h", desc: "To your bank, after your event" },
                    { title: "QR", desc: "Instant gate check-in" },
                  ].map((stat, i) => (
                    <div
                      key={i}
                      className="bg-[#F5F0E8]/60 p-6 rounded-[20px] border border-black/[0.08] text-center"
                    >
                      <div className="text-3xl font-black font-heading text-black mb-1">
                        {stat.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 font-bold uppercase tracking-wider">
                        {stat.desc}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Event Professionals Showcase */}
            <div className="w-full mb-16">
              <HomepageProfessionalsSection categoryGroups={professionalsCategoryGroups} />
            </div>

            {/* Past Events Archive Section */}
            {archiveEvents.length > 0 && (
              <div className="w-full mt-12">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8">
                  <div>
                    <h2 className="text-2xl font-bold font-heading text-zinc-500 tracking-tight">
                      Past listings
                    </h2>
                    <p className="text-zinc-400 text-sm mt-1">
                      Relive the events that brought everyone together, and the routes that got them there.
                    </p>
                  </div>
                  <Link
                    href="/archive"
                    className="flex items-center gap-1.5 text-zinc-600 hover:text-black transition-colors font-bold text-sm mt-4 sm:mt-0 group"
                  >
                    See full archive{" "}
                    <HiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  {archiveEvents.map((event) => (
                    <Link
                      href={event.slug ? `/events/${event.slug}` : "#"}
                      key={event.id}
                      className="block group"
                    >
                      <div className="bg-white rounded-[20px] border border-black/[0.08] overflow-hidden h-full flex flex-col hover:border-black/20 hover:shadow-md transition-all">
                        <div className="relative h-40 w-full bg-zinc-900 overflow-hidden shrink-0">
                          {event.featured_image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={event.featured_image}
                              alt={event.title}
                              className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500"
                            />
                          ) : (
                            <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
                              <HiTicket className="w-8 h-8 text-zinc-700" />
                            </div>
                          )}
                          <div className="absolute top-2 right-2 px-2.5 py-1 bg-black/70 backdrop-blur-md rounded-full text-[10px] font-bold text-zinc-300 uppercase tracking-wider">
                            Ended
                          </div>
                        </div>
                        <div className="p-4 flex flex-col flex-1">
                          <h3 className="font-bold text-sm text-zinc-900 line-clamp-1 mb-1">
                            {event.title}
                          </h3>
                          <p className="text-xs text-zinc-400">
                            {event.start_date
                              ? new Date(event.start_date).toLocaleDateString()
                              : "TBA"}
                          </p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* 5. Stark Black Revolut Footer */}
      <Footer theme="dark" />
    </div>
  );
}
