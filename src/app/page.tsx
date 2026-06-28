import { Search, ArrowRight, Ticket, ShieldCheck, Zap } from "lucide-react";
import Link from "next/link";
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
import { Rocket } from "lucide-react";
import type { Metadata } from 'next';

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "ASIKKO — The right time for every event",
  description: "Africa's Event Operating System. Discover events, buy tickets in seconds, and walk in with a QR code.",
  openGraph: {
    title: "ASIKKO — The right time for every event",
    description: "Africa's Event Operating System. Discover events, buy tickets in seconds, and walk in with a QR code.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL
  },
  twitter: {
    card: "summary_large_image",
    title: "ASIKKO — The right time for every event",
    description: "Africa's Event Operating System. Discover events, buy tickets in seconds, and walk in with a QR code.",
    images: ["/logo-header.png"]
  }
});

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Fetch all events for homepage
  const { data: dbEvents } = await supabase
    .from("events")
    .select("*")
    .eq("status", "published")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  // Fetch professionals for homepage section
  const professionalsCategoryGroups = await getFeaturedByCategory(4);

  // Amplify: a handful of live campaigns to feature ("Earn With Asikko").
  // Defensive: getMarketplaceCampaigns never throws. Sort by earning potential,
  // then take the top 6.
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
      <main className="flex-1 flex flex-col">
        
        {/* 2. Hero Section */}
        <div className="relative w-full overflow-hidden bg-[#0D0D0D] pt-20 pb-20 md:pt-24 md:pb-28 px-6 md:px-12 flex flex-col items-center">
          {/* Background Image with ASIKKO Black Gradient Mask */}
          <div className="absolute inset-0 z-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img 
              src="https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1920&q=80" 
              alt="Concert background" 
              className="w-full h-full object-cover opacity-35"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0D0D0D]/95 via-[#0D0D0D]/90 to-[#0D0D0D]/97 mix-blend-multiply" />
          </div>

          <div className="relative z-10 w-full max-w-4xl flex flex-col items-center text-center mt-4 stagger">
            {/* Badge */}
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs font-bold text-amber-300 mb-6 uppercase tracking-wider">
              ✨ Nigeria&apos;s #1 ticketing marketplace
            </span>

            {/* Heading */}
            <h1 className="text-[1.9rem] sm:text-5xl md:text-6xl font-extrabold font-heading tracking-tight leading-tight mb-6 text-white break-words">
              Find your next <br className="sm:hidden" />
              <span className="text-amber-500 block sm:inline">unforgettable night.</span>
            </h1>

            {/* Description */}
            <p className="text-base sm:text-lg text-zinc-100/90 max-w-2xl mb-10 leading-relaxed font-medium">
              Concerts, conferences, festivals and more. Discover thousands of live events across Nigeria. Book in seconds, walk in with a QR code.
            </p>
            
            {/* Hero Search Bar */}
            <div className="bg-white/95 backdrop-blur-md border border-white/20 w-full max-w-3xl flex flex-col md:flex-row items-center p-2 rounded-2xl gap-2 shadow-2xl">
              <div className="flex-1 flex items-center gap-3 px-4 py-3.5 w-full border-b border-zinc-200/50 md:border-b-0 md:border-r md:border-zinc-200/50">
                <Search className="w-5 h-5 text-indigo-500/70" />
                <input 
                  type="text" 
                  placeholder="Search artists, events, venues..." 
                  className="bg-transparent border-none outline-none w-full text-zinc-800 placeholder:text-zinc-400 text-sm font-medium focus:ring-0"
                />
              </div>
              <button className="w-full md:w-auto px-8 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition-all active:scale-[0.97] flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer">
                Search events
              </button>
            </div>

            {/* FlexPay supporting message */}
            <p className="mt-5 text-sm text-white/85 font-medium">
              🎟️ Reserve eligible tickets with just <span className="text-amber-400 font-bold">30% upfront</span> using Asikko FlexPay.{" "}
              <Link href="/flexpay" className="underline font-bold hover:text-white transition-colors">Learn more</Link>
            </p>

            {/* Core Features bullets */}
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 mt-10 text-xs font-bold text-white/90 uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <div className="flex -space-x-1.5 mr-1">
                  <div className="w-5 h-5 rounded-full bg-emerald-500 border border-white" />
                  <div className="w-5 h-5 rounded-full bg-zinc-200 border border-white" />
                  <div className="w-5 h-5 rounded-full bg-purple-500 border border-white" />
                </div>
                50,000+ happy fans
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-500" /> Secure Transactpay checkout
              </span>
              <span className="flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" /> Instant QR tickets
              </span>
            </div>
          </div>
        </div>

        {/* Content Centered Container */}
        <div className="w-full max-w-6xl mx-auto px-6 md:px-12 py-16 flex flex-col items-center">

          {/* 2.5 Asikko FlexPay feature strip */}
          <div data-reveal className="w-full mb-16 relative z-10">
            <div className="rounded-2xl border border-orange-200 dark:border-orange-500/20 bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-500/10 dark:to-amber-500/5 px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="text-2xl shrink-0">🟠</span>
                <div>
                  <p className="font-bold font-heading text-zinc-900 dark:text-white">Reserve Now. Pay Your Way.</p>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5 max-w-xl">
                    Secure eligible event tickets today with just 30% upfront and complete payment before the event begins — with Asikko FlexPay.
                  </p>
                </div>
              </div>
              <Link
                href="/flexpay"
                className="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-[#FF3D1F] text-white font-bold text-sm hover:opacity-95 transition shadow-md shadow-orange-500/20"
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
              <h2 className="text-3xl font-bold font-heading text-indigo-500 tracking-tight">Browse by category</h2>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">Find exactly what you are looking for</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 stagger">
              {homepageCategories.map((cat, i) => (
                <Link 
                  href={`/events?category=${cat.label}`} 
                  key={i} 
                  className="glass-card p-5 text-center hover:border-indigo-500/30 transition-all duration-300 hover:shadow-md hover:shadow-indigo-500/5 group press hover-lift"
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
                <h2 className="text-3xl font-bold font-heading text-indigo-500 tracking-tight">Trending now</h2>
                <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">Featured events you don&apos;t want to miss</p>
              </div>
              <Link href="/events" className="flex items-center gap-1.5 text-indigo-500 hover:text-indigo-600 transition-colors font-bold text-sm mt-4 sm:mt-0 group">
                View all events <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>

            {carouselEvents.length > 0 ? (
              <div className="flex flex-col items-center">
                <div className="w-full mb-10">
                  <LatestEventsCarousel events={carouselEvents} />
                </div>
                <Link 
                  href="/events"
                  className="px-8 py-4 rounded-2xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-sm transition-all shadow-lg shadow-indigo-500/20 hover:scale-[1.02] active:scale-[0.98] flex items-center gap-2 group cursor-pointer"
                >
                  View More Events
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            ) : (
              <div className="w-full text-center py-16 px-6 bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 rounded-3xl shadow-sm">
                <Ticket className="w-12 h-12 text-indigo-500/30 mx-auto mb-3 animate-pulse" />
                <h3 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">No Events Scheduled Yet</h3>
                <p className="text-zinc-500 text-sm mt-1 max-w-sm mx-auto">Check back later or register as an organizer to list your own events!</p>
              </div>
            )}
          </div>

          {/* 4.4 Earn With Asikko — Amplify discovery (everyone; null if empty) */}
          {amplifyCampaigns.length > 0 && (
            <div data-reveal className="w-full mb-24 relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] text-xs font-bold uppercase tracking-wide mb-2">
                    <Rocket className="w-3.5 h-3.5" /> Asikko Amplify
                  </span>
                  <h2 className="text-3xl font-bold font-heading text-[#FF3D1F] tracking-tight">
                    Earn With Asikko
                  </h2>
                  <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">
                    Promote events you love and earn on every ticket you drive.
                  </p>
                </div>
                <Link
                  href="/amplify"
                  className="flex items-center gap-1.5 text-[#FF3D1F] hover:opacity-80 transition-opacity font-bold text-sm mt-4 sm:mt-0 group"
                >
                  Browse all campaigns{" "}
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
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

          {/* 4.5 For Event Professionals CTA Section */}
          <div data-reveal className="w-full mb-12 relative z-10">
            <div className="rounded-3xl bg-indigo-500/10 dark:bg-indigo-500/5 border border-indigo-500/20 dark:border-indigo-500/15 p-8 md:p-12 grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">

              <div className="lg:col-span-3 space-y-6">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 text-xs font-bold text-indigo-600 uppercase tracking-wide">
                  For Event Professionals
                </span>
                <h2 className="text-3xl md:text-4xl font-bold font-heading text-indigo-600 dark:text-indigo-400 tracking-tight leading-tight">
                  Get hired at events across Nigeria.
                </h2>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed max-w-lg">
                  Join our vetted directory of photographers, DJs, MCs, decorators and more. Clients search, you get booked — no commission taken.
                </p>

                <div className="flex flex-wrap gap-4 pt-2">
                  <Link
                    href="/professionals/register"
                    className="px-6 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-sm transition-all shadow-md shadow-indigo-500/10"
                  >
                    Create Your Profile
                  </Link>
                  <Link
                    href="/login?next=/professional"
                    className="px-6 py-3 rounded-xl border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/5 font-bold text-sm transition-all"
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
                  <div key={i} className="bg-white/80 dark:bg-white/5 p-5 rounded-2xl border border-indigo-500/10 dark:border-indigo-500/15 text-center min-w-0">
                    <div className="text-2xl sm:text-3xl font-bold font-heading text-indigo-500 mb-1 break-words">{stat.title}</div>
                    <div className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">{stat.desc}</div>
                  </div>
                ))}
              </div>

            </div>
          </div>

          {/* 4.6 Discover Event Professionals Section */}
          <HomepageProfessionalsSection categoryGroups={professionalsCategoryGroups} />

          {/* 5. For Event Organisers Section */}
          <div data-reveal className="w-full mb-8 relative z-10">
            <div className="rounded-3xl bg-indigo-500/10 dark:bg-indigo-500/5 border border-indigo-500/20 dark:border-indigo-500/15 p-8 md:p-12 grid grid-cols-1 lg:grid-cols-5 gap-8 items-center">
              
              <div className="lg:col-span-3 space-y-6">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 text-xs font-bold text-indigo-600 uppercase tracking-wide">
                  For event organisers
                </span>
                <h2 className="text-3xl md:text-4xl font-bold font-heading text-indigo-600 dark:text-indigo-400 tracking-tight leading-tight">
                  Sell tickets online in minutes.
                </h2>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed max-w-lg">
                  List your event, set ticket types and prices, get paid via Transactpay, and let attendees check in with QR codes. Do it all from one dashboard.
                </p>

                <div className="flex flex-wrap gap-4 pt-2">
                  <Link 
                    href="/signup" 
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold text-sm transition-all shadow-md shadow-amber-500/10"
                  >
                    List your event
                  </Link>
                  <Link 
                    href="/login" 
                    className="px-6 py-3 rounded-xl border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/5 font-bold text-sm transition-all"
                  >
                    Organiser login
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-2 grid grid-cols-2 gap-4">
                {[
                  { title: "0%", desc: "Setup fees" },
                  { title: "4%", desc: "Platform fee" },
                  { title: "24h", desc: "Payout time" },
                  { title: "QR", desc: "Instant check-in" }
                ].map((stat, i) => (
                  <div key={i} className="bg-white/80 dark:bg-white/5 p-5 rounded-2xl border border-indigo-500/10 dark:border-indigo-500/15 text-center min-w-0">
                    <div className="text-2xl sm:text-3xl font-bold font-heading text-indigo-500 mb-1 break-words">{stat.title}</div>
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
                  <Rocket className="w-3.5 h-3.5" /> Asikko Amplify
                </span>
                <h2 className="text-3xl md:text-4xl font-bold font-heading text-[#FF3D1F] tracking-tight leading-tight">
                  Promote events. Earn rewards.
                </h2>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed max-w-lg">
                  Turn your audience into income. Join a campaign, share your unique link or promo code, and earn commission on every ticket you drive — no fee to join, no approval needed.
                </p>

                <div className="flex flex-wrap gap-4 pt-2">
                  <Link
                    href="/amplify"
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF3D1F] to-[#E62F12] hover:opacity-90 text-white font-bold text-sm transition-all shadow-md shadow-[#FF3D1F]/10"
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
                  <p className="text-zinc-500 text-sm mt-1">Look back at incredible past experiences</p>
                </div>
                <Link href="/archive" className="flex items-center gap-1.5 text-zinc-400 hover:text-zinc-500 transition-colors font-bold text-sm mt-4 sm:mt-0 group">
                  See more <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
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
                            <Ticket className="w-8 h-8 text-zinc-700" />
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
