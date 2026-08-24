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
import { HiMagnifyingGlass, HiArrowRight, HiTicket, HiShieldCheck, HiBolt, HiSparkles, HiRocketLaunch, HiUserGroup, HiPaperAirplane, HiShare } from "react-icons/hi2";
import type { Metadata } from 'next';

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "ASIKKO — Live events, elevated.",
  description: "Discover concerts, conferences, festivals, and culture. Reserve in seconds, walk in effortlessly.",
  openGraph: {
    title: "ASIKKO — Live events, elevated.",
    description: "Discover concerts, conferences, festivals, and culture. Reserve in seconds, walk in effortlessly.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL
  },
  twitter: {
    card: "summary_large_image",
    title: "ASIKKO — Live events, elevated.",
    description: "Discover concerts, conferences, festivals, and culture. Reserve in seconds, walk in effortlessly.",
    images: ["/logo-header.png"]
  }
});

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Live global platform fee for the homepage stat. Honors zero_fee_mode and
  // falls back to the 4% default when the config row is missing/unreadable.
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

  // Fetch all events for homepage
  const { data: dbEvents } = await supabase
    .from("events")
    .select("*")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  // Fetch professionals for homepage section
  const professionalsCategoryGroups = await getFeaturedByCategory(4);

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
  
  const activeEvents = allEvents.filter(e => {
    const end = e.end_date ? new Date(e.end_date).getTime() : new Date(e.start_date).getTime();
    return end >= thresholdTime;
  });

  const pastEvents = allEvents.filter(e => {
    const end = e.end_date ? new Date(e.end_date).getTime() : new Date(e.start_date).getTime();
    return end < thresholdTime;
  });

  const carouselEvents = activeEvents.slice(0, 4);
  const archiveEvents = pastEvents.slice(0, 4);

  // Fetch actual categories to get accurate dynamic event counts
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

  const homepageCategories = defaultCategories.map(cat => {
    const count = categoryCounts[cat.label] || 0;
    return {
      ...cat,
      count: `${count} ${count === 1 ? 'event' : 'events'}`
    };
  });

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      
      {/* 1. Header Navigation */}
      <Navbar user={user} theme="light" />

      {/* Main Body */}
      <main className="flex-1 flex flex-col pt-16">
        
        {/* 2. Hero Section — Abstract Live Event Stage Background */}
        <div className="relative w-full overflow-hidden bg-[#0D0D0D] pt-24 pb-24 md:pt-32 md:pb-36 px-6 md:px-12 flex flex-col items-center">
          
          {/* Abstract Live Event Stage Background Canvas & Spotlights */}
          <HeroLiveStageBackground />

          <div className="relative z-10 w-full max-w-4xl flex flex-col items-center text-center stagger">
            {/* Asikko Crown Badge */}
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 dark:bg-white/5 border border-white/15 text-xs font-bold text-white mb-6 backdrop-blur-xl shadow-lg shadow-[#FF3D1F]/10">
              <HiSparkles className="w-3.5 h-3.5 text-[#F0C040]" />
              <span>Africa&apos;s Next-Gen Event OS</span>
            </span>

            {/* Apple High-Contrast Headline with Asikko Flame */}
            <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold font-heading tracking-tight leading-[1.08] mb-6 text-white max-w-3xl">
              Live events, <br className="hidden sm:inline" />
              <span className="text-[#FF3D1F]">
                elevated.
              </span>
            </h1>

            {/* Crisp Subtitle */}
            <p className="text-base sm:text-xl text-zinc-300 max-w-2xl mb-12 font-normal leading-relaxed">
              Discover concerts, festivals, conferences, and culture. Reserve in seconds, walk in effortlessly.
            </p>
            
            {/* Hero Search Bar — Translucent Apple Floating Dock */}
            <div className="bg-white/15 dark:bg-zinc-900/60 backdrop-blur-2xl border border-white/20 dark:border-white/10 w-full max-w-2xl flex flex-col md:flex-row items-center p-2 rounded-full gap-2 shadow-2xl shadow-black/40">
              <div className="flex-1 flex items-center gap-3 px-5 py-3 w-full">
                <HiMagnifyingGlass className="w-5 h-5 text-white/70" />
                <input 
                  type="text" 
                  placeholder="Search events, artists, venues..." 
                  className="bg-transparent border-none outline-none w-full text-white placeholder:text-white/50 text-sm font-medium focus:ring-0"
                />
              </div>
              <button className="press w-full md:w-auto px-8 py-3.5 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-semibold transition-all active:scale-[0.97] flex items-center justify-center gap-2 shadow-lg shadow-[#FF3D1F]/25 cursor-pointer text-sm">
                Search
              </button>
            </div>

            {/* FlexPay supporting message */}
            <p className="mt-6 text-xs sm:text-sm text-white/80 font-medium flex items-center gap-1.5 justify-center">
              <span>🎟️ Love it now, pay your way — reserve with</span>
              <span className="text-[#F0C040] font-bold">30% upfront</span>
              <span>on Asikko FlexPay.</span>
              <Link href="/flexpay" className="underline font-semibold hover:text-[#FF3D1F] transition-colors ml-1">Learn more</Link>
            </p>

            {/* Micro Feature Indicators */}
            <div className="flex flex-wrap items-center justify-center gap-8 mt-12 text-xs font-semibold text-white/80 tracking-wide">
              <span className="flex items-center gap-2">
                <HiShieldCheck className="w-4 h-4 text-[#3D6B4A]" /> Secure Checkout
              </span>
              <span className="flex items-center gap-2">
                <HiBolt className="w-4 h-4 text-[#FF3D1F]" /> Instant Digital Ticket
              </span>
              <span className="flex items-center gap-2">
                <HiSparkles className="w-4 h-4 text-[#FF3D1F]" /> Zero Hidden Fees
              </span>
            </div>
          </div>
        </div>

        {/* Content Centered Container */}
        <div className="w-full max-w-6xl mx-auto px-6 md:px-12 py-16 flex flex-col items-center">

          {/* 2.5 Asikko FlexPay feature strip */}
          <div data-reveal className="w-full mb-16 relative z-10">
            <div className="rounded-2xl border border-[#FF3D1F]/20 dark:border-[#FF3D1F]/20 bg-[#FF3D1F]/10 px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="text-2xl shrink-0">🟠</span>
                <div>
                  <p className="font-bold font-heading text-zinc-900 dark:text-white">Reserve Now. Pay Your Way.</p>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5 max-w-xl">
                    Spread the cost, keep the seat. Lock in eligible tickets with just 30% upfront and finish paying before the doors open — only with Asikko FlexPay.
                  </p>
                </div>
              </div>
              <Link
                href="/flexpay"
                className="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#FF3D1F] text-white font-bold text-sm hover:opacity-95 transition shadow-md shadow-[#FF3D1F]/20"
              >
                Learn More
              </Link>
            </div>
          </div>

          {/* 2.6 Asikko Pulse — personalized sections (logged-in only; each
              returns null when empty, so logged-out / empty states are clean). */}
          {user && (
            <>
              <ForYouSection userId={user.id} />
              <FromOrganizersYouFollowSection userId={user.id} />
              <RecentlyViewedSection userId={user.id} />
              <SavedForLaterSection userId={user.id} />
            </>
          )}

          {/* 3. Browse by Category */}
          <div data-reveal className="w-full mb-24 relative z-10">
            <div className="text-center mb-12">
              <h2 className="text-3xl font-bold font-heading text-[#FF3D1F] tracking-tight">Browse by category</h2>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">Whatever moves you, it&apos;s here.</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 stagger">
              {homepageCategories.map((cat, i) => (
                <Link 
                  href={`/events?category=${cat.label}`} 
                  key={i} 
                  className="glass-card p-5 text-center hover:border-[#FF3D1F]/40 transition-all duration-300 hover:shadow-md hover:shadow-[#FF3D1F]/5 group press hover-lift"
                >
                  <div className="text-3xl mb-3 group-hover:scale-110 transition-transform">{cat.emoji}</div>
                  <h4 className="font-bold text-sm text-zinc-800 dark:text-zinc-100">{cat.label}</h4>
                  <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider block mt-1">{cat.count}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* 4. Trending Now / Featured Events */}
          <div data-reveal className="w-full mb-24 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10">
              <div>
                <h2 className="text-3xl font-bold font-heading text-[#FF3D1F] tracking-tight">Trending now</h2>
                <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">The events everyone&apos;s talking about right now.</p>
              </div>
              <Link href="/events" className="flex items-center gap-1.5 text-[#FF3D1F] hover:opacity-80 transition-colors font-bold text-sm mt-4 sm:mt-0 group">
                View all events <HiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>

            {carouselEvents.length > 0 ? (
              <div className="flex flex-col items-center">
                <div className="w-full mb-10">
                  <LatestEventsCarousel events={carouselEvents} />
                </div>
                <Link 
                  href="/events"
                  className="px-8 py-4 rounded-2xl bg-[#FF3D1F] hover:bg-[#FF3D1F]/90 text-white font-bold text-sm transition-all shadow-lg shadow-[#FF3D1F]/20 hover:scale-[1.02] active:scale-[0.98] flex items-center gap-2 group cursor-pointer"
                >
                  View More Events
                  <HiArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            ) : (
              <div className="w-full text-center py-16 px-6 bg-white dark:bg-zinc-900 border border-[#FF3D1F] dark:border-white/10 rounded-3xl shadow-sm">
                <HiTicket className="w-12 h-12 text-[#FF3D1F]/30 mx-auto mb-3 animate-pulse" />
                <h3 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">Nothing on the calendar — yet.</h3>
                <p className="text-zinc-500 text-sm mt-1 max-w-sm mx-auto">Check back soon, or become an organizer and be the first to light up the lineup.</p>
              </div>
            )}
          </div>

          {/* 4.5 Earn With Asikko — Amplify discovery (everyone; null if empty) */}
          {amplifyCampaigns.length > 0 && (
            <div data-reveal className="w-full mb-24 relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] text-xs font-bold uppercase tracking-wide mb-2">
                    <HiRocketLaunch className="w-3.5 h-3.5" /> Asikko Amplify
                  </span>
                  <h2 className="text-3xl font-bold font-heading text-[#FF3D1F] tracking-tight">
                    Earn With Asikko
                  </h2>
                  <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">
                    Share the events you love and earn on every ticket you bring through the door.
                  </p>
                </div>
                <Link
                  href="/amplify"
                  className="flex items-center gap-1.5 text-[#FF3D1F] hover:opacity-80 transition-opacity font-bold text-sm mt-4 sm:mt-0 group"
                >
                  Browse all campaigns{" "}
                  <HiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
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

          {/* 4.6 More ways to go — Group Orders + Ticket Transfers + FlexPay Chip-In */}
          <div data-reveal className="w-full mb-24 relative z-10">
            <div className="text-center mb-10">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] text-xs font-bold uppercase tracking-wide mb-2">
                <HiSparkles className="w-3.5 h-3.5" /> More ways to go
              </span>
              <h2 className="text-3xl font-bold font-heading text-[#FF3D1F] tracking-tight">
                Go together. Or pass it on.
              </h2>
              <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">
                Three ways Asikko keeps you in the room.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Group Orders */}
              <div className="rounded-3xl bg-[#FF3D1F]/[0.06] dark:bg-[#FF3D1F]/[0.05] border border-[#FF3D1F]/20 dark:border-[#FF3D1F]/15 p-8 flex flex-col">
                <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-[#FF3D1F]/10 text-[#FF3D1F] mb-4">
                  <HiUserGroup className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">
                  Buy as a group. Everyone pays their share.
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed flex-1">
                  One order for your whole crew. Split the cost evenly or set custom amounts, and each
                  member pays their own share through a secure link — tickets land in every inbox when
                  the group completes.
                </p>
                <Link
                  href="/features/group-orders"
                  className="mt-6 inline-flex items-center gap-1.5 text-[#FF3D1F] hover:opacity-80 transition-opacity font-bold text-sm group"
                >
                  Learn more <HiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>

              {/* Ticket Transfers */}
              <div className="rounded-3xl bg-[#FF3D1F]/[0.06] dark:bg-[#FF3D1F]/[0.05] border border-[#FF3D1F]/20 dark:border-[#FF3D1F]/15 p-8 flex flex-col">
                <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-[#FF3D1F]/10 text-[#FF3D1F] mb-4">
                  <HiPaperAirplane className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">
                  Plans changed? Pass your ticket on.
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed flex-1">
                  Hand your ticket to a friend in two taps. They accept through a secure invite link and
                  the ticket — QR code and all — is theirs. Never let a ticket go to waste.
                </p>
                <Link
                  href="/features/ticket-transfers"
                  className="mt-6 inline-flex items-center gap-1.5 text-[#FF3D1F] hover:opacity-80 transition-opacity font-bold text-sm group"
                >
                  Learn more <HiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>

              {/* FlexPay Chip-In */}
              <div className="rounded-3xl bg-[#FF3D1F]/[0.06] dark:bg-[#FF3D1F]/[0.05] border border-[#FF3D1F]/20 dark:border-[#FF3D1F]/15 p-8 flex flex-col">
                <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-[#FF3D1F]/10 text-[#FF3D1F] mb-4">
                  <HiShare className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">
                  Let someone chip in toward your ticket.
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed flex-1">
                  With FlexPay Chip-In, share a link and let family or friends contribute to your
                  installment balance — any amount, no account needed for them.
                </p>
                <Link
                  href="/features/flexpay-chip-in"
                  className="mt-6 inline-flex items-center gap-1.5 text-[#FF3D1F] hover:opacity-80 transition-opacity font-bold text-sm group"
                >
                  Learn more <HiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>
            </div>
          </div>

          {/* 4.7 For Event Professionals CTA Section */}
          <div data-reveal className="w-full mb-12 relative z-10">
            <div className="rounded-3xl bg-[#FF3D1F]/10 dark:bg-[#FF3D1F]/5 border border-[#FF3D1F]/40 dark:border-[#FF3D1F]/40 p-8 md:p-12 grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">

              <div className="lg:col-span-3 space-y-6">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF3D1F]/10 text-xs font-bold text-[#FF3D1F] uppercase tracking-wide">
                  For Event Professionals
                </span>
                <h2 className="text-3xl md:text-4xl font-bold font-heading text-[#FF3D1F] dark:text-[#FF3D1F] tracking-tight leading-tight">
                  Get booked for the events that need you.
                </h2>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed max-w-lg">
                  Photographers, DJs, MCs, decorators and more — join our vetted directory, get discovered by clients searching right now, and keep 100% of what you earn. We never take a cut.
                </p>

                <div className="flex flex-wrap gap-4 pt-2">
                  <Link
                    href="/professionals/register"
                    className="px-6 py-3 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-sm transition-all shadow-md shadow-[#FF3D1F]/10"
                  >
                    Create Your Profile
                  </Link>
                  <Link
                    href="/login?next=/professional"
                    className="px-6 py-3 rounded-xl border border-[#FF3D1F]/40 text-[#FF3D1F] dark:text-[#FF3D1F] hover:bg-[#FF3D1F]/5 font-bold text-sm transition-all"
                  >
                    Professional Login
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-2 grid grid-cols-2 gap-4">
                {[
                  { title: "₦0", desc: "listing fee" },
                  { title: "Free", desc: "forever plan" },
                  { title: "1,000+", desc: "monthly searches" },
                  { title: "Direct", desc: "client contact" },
                ].map((stat, i) => (
                  <div key={i} className="bg-white/80 dark:bg-white/5 p-5 rounded-2xl border border-[#FF3D1F]/40 dark:border-[#FF3D1F]/40 text-center min-w-0">
                    <div className="text-2xl sm:text-3xl font-bold font-heading text-[#FF3D1F] mb-1 break-words">{stat.title}</div>
                    <div className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">{stat.desc}</div>
                  </div>
                ))}
              </div>

            </div>
          </div>

          {/* 4.8 Discover Event Professionals Section */}
          <HomepageProfessionalsSection categoryGroups={professionalsCategoryGroups} />

          {/* 5. For Event Organisers Section */}
          <div data-reveal className="w-full mb-8 relative z-10">
            <div className="rounded-3xl bg-[#FF3D1F]/10 dark:bg-[#FF3D1F]/5 border border-[#FF3D1F]/40 dark:border-[#FF3D1F]/40 p-8 md:p-12 grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">
              
              <div className="lg:col-span-3 space-y-6">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF3D1F]/10 text-xs font-bold text-[#FF3D1F] uppercase tracking-wide">
                  For event organisers
                </span>
                <h2 className="text-3xl md:text-4xl font-bold font-heading text-[#FF3D1F] dark:text-[#FF3D1F] tracking-tight leading-tight">
                  Sell tickets in minutes. Get paid in hours.
                </h2>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed max-w-lg">
                  List your event, set your tiers and pricing, and start selling in minutes. Get paid securely through Transactpay, check guests in with a QR scan, and run the whole show from one dashboard.
                </p>

                <div className="flex flex-wrap gap-4 pt-2">
                  <Link 
                    href="/signup" 
                    className="px-6 py-3 rounded-xl bg-[#FF3D1F] text-white font-bold text-sm transition-all shadow-md shadow-[#FF3D1F]/10"
                  >
                    List your event
                  </Link>
                  <Link 
                    href="/login" 
                    className="px-6 py-3 rounded-xl border border-[#FF3D1F]/40 text-[#FF3D1F] dark:text-[#FF3D1F] hover:bg-[#FF3D1F]/5 font-bold text-sm transition-all"
                  >
                    Organiser login
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-2 grid grid-cols-2 gap-4">
                {zeroFeeActive && (
                  <div className="col-span-2 rounded-2xl border border-bamboo-500/40 bg-bamboo-500/10 px-5 py-4 text-center">
                    <p className="text-sm font-bold font-heading text-bamboo-700 dark:text-bamboo-400">
                      Zero fees, all vibes.
                    </p>
                    <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      For now, we&apos;re not taking a kobo from your ticket sales — our gift to
                      your event. Every naira on your gate stays exactly where it belongs: with you.
                    </p>
                  </div>
                )}
                {[
                  { title: "0%", desc: "Setup fees" },
                  {
                    title: zeroFeeActive ? "₦0" : `${platformFeePercent}%`,
                    desc: zeroFeeActive ? "Platform fee · our gift" : "Platform fee",
                  },
                  { title: "24h", desc: "Payout time" },
                  { title: "QR", desc: "Instant check-in" }
                ].map((stat, i) => (
                  <div key={i} className="bg-white/80 dark:bg-white/5 p-5 rounded-2xl border border-[#FF3D1F]/40 dark:border-[#FF3D1F]/40 text-center min-w-0">
                    <div className="text-2xl sm:text-3xl font-bold font-heading text-[#FF3D1F] mb-1 break-words">{stat.title}</div>
                    <div className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">{stat.desc}</div>
                  </div>
                ))}
              </div>

            </div>
          </div>

          {/* 5.4 Asikko Amplify — always-on promo (earn by promoting events) */}
          <div data-reveal className="w-full mt-12 mb-8 relative z-10">
            <div className="rounded-3xl bg-[#FF3D1F]/[0.06] dark:bg-[#FF3D1F]/[0.05] border border-[#FF3D1F]/20 dark:border-[#FF3D1F]/15 p-8 md:p-12 grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">

              <div className="lg:col-span-3 space-y-6">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF3D1F]/10 text-xs font-bold text-[#FF3D1F] uppercase tracking-wide">
                  <HiRocketLaunch className="w-3.5 h-3.5" /> Asikko Amplify
                </span>
                <h2 className="text-3xl md:text-4xl font-bold font-heading text-[#FF3D1F] tracking-tight leading-tight">
                  Promote events. Earn rewards.
                </h2>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed max-w-lg">
                  Turn your audience into income. Join a campaign, share your link or promo code, and earn on every ticket you drive — free to join, no approvals, no waiting.
                </p>

                <div className="flex flex-wrap gap-4 pt-2">
                  <Link
                    href="/amplify"
                    className="px-6 py-3 rounded-xl bg-[#FF3D1F] hover:opacity-90 text-white font-bold text-sm transition-all shadow-md shadow-[#FF3D1F]/10"
                  >
                    Start earning
                  </Link>
                  <Link
                    href="/amplify"
                    className="px-6 py-3 rounded-xl border border-[#FF3D1F]/30 text-[#FF3D1F] hover:bg-[#FF3D1F]/5 font-bold text-sm transition-all"
                  >
                    Browse campaigns
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-2 grid grid-cols-2 gap-4">
                {[
                  { title: "₦0", desc: "To join" },
                  { title: "Per sale", desc: "You earn" },
                  { title: "30-day", desc: "Link tracking" },
                  { title: "Instant", desc: "Link + promo" },
                ].map((stat, i) => (
                  <div key={i} className="bg-white/80 dark:bg-white/5 p-5 rounded-2xl border border-[#FF3D1F]/10 dark:border-[#FF3D1F]/15 text-center min-w-0">
                    <div className="text-2xl sm:text-3xl font-bold font-heading text-[#FF3D1F] mb-1 break-words">{stat.title}</div>
                    <div className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">{stat.desc}</div>
                  </div>
                ))}
              </div>

            </div>
          </div>

          {/* 5.5 Past Events Archive Section */}
          {archiveEvents.length > 0 && (
            <div data-reveal className="w-full mt-12 relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8">
                <div>
                  <h2 className="text-2xl font-bold font-heading text-zinc-400 dark:text-zinc-500 tracking-tight">Past Events Archive</h2>
                  <p className="text-zinc-500 text-sm mt-1">Relive the moments that brought everyone together.</p>
                </div>
                <Link href="/archive" className="flex items-center gap-1.5 text-zinc-400 hover:text-zinc-500 transition-colors font-bold text-sm mt-4 sm:mt-0 group">
                  See more <HiArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 opacity-80 hover:opacity-100 transition-opacity duration-300">
                {archiveEvents.map((event) => (
                  <Link href={event.slug ? `/events/${event.slug}` : '#'} key={event.id} className="block group">
                    <div className="glass-card overflow-hidden h-full flex flex-col border border-zinc-200/50 dark:border-white/5 hover:border-zinc-300 dark:hover:border-white/10 transition-colors">
                      <div className="relative h-40 w-full bg-zinc-800 overflow-hidden shrink-0">
                        {event.featured_image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={event.featured_image} alt={event.title} className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500" />
                        ) : (
                          <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
                            <HiTicket className="w-8 h-8 text-zinc-700" />
                          </div>
                        )}
                        <div className="absolute top-2 right-2 px-2 py-1 bg-black/60 backdrop-blur-md rounded text-[10px] font-bold text-zinc-300 uppercase tracking-wider">
                          Ended
                        </div>
                      </div>
                      <div className="p-4 flex flex-col flex-1">
                        <h3 className="font-bold text-sm text-zinc-800 dark:text-zinc-200 line-clamp-1 mb-1">{event.title}</h3>
                        <p className="text-xs text-zinc-500">
                          {event.start_date ? new Date(event.start_date).toLocaleDateString() : 'TBA'}
                        </p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

        </div>
      </main>

      {/* 6. Footer Section */}
      <Footer theme="light" />

    </div>
  );
}
