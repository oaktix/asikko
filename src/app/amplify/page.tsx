import type { Metadata } from "next";
import Link from "next/link";
import { Rocket, TrendingUp, Wallet, Sparkles } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { createClient } from "@/lib/supabase/server";
import { getMarketplaceCampaigns } from "@/lib/referrals/marketplace";
import MarketplaceGrid from "@/components/amplify/MarketplaceGrid";
import RecommendedCampaigns from "@/components/amplify/RecommendedCampaigns";

export const metadata: Metadata = {
  title: "Amplify — Earn by Promoting Events | ASIKKO",
  description:
    "Join Asikko Amplify. Promote events you love, share your link, and earn rewards on every ticket you drive.",
};

export default async function AmplifyMarketplacePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const cards = await getMarketplaceCampaigns();

  // For logged-in users, resolve which campaigns they've already joined + which
  // are their own events (can't affiliate your own).
  let joinedCampaignIds: string[] = [];
  let ownEventCampaignIds: string[] = [];
  if (user) {
    const campaignIds = cards.map((c) => c.campaignId);
    if (campaignIds.length > 0) {
      const { data: memberships } = await supabase
        .from("campaign_affiliates")
        .select("campaign_id")
        .eq("affiliate_id", user.id)
        .in("campaign_id", campaignIds);
      joinedCampaignIds = (memberships ?? []).map((m) => m.campaign_id as string);
    }
    ownEventCampaignIds = cards
      .filter((c) => c.organizerId === user.id)
      .map((c) => c.campaignId);
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100">
      <Navbar user={user} theme="light" />

      {/* Hero */}
      <div className="bg-gradient-to-br from-[#FF3D1F] to-[#E62F12] pt-28 pb-16 px-6">
        <div className="max-w-6xl mx-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-white text-xs font-bold mb-5">
            <Rocket className="w-3.5 h-3.5" /> ASIKKO AMPLIFY
          </span>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white font-heading max-w-2xl leading-tight">
            Earn by Promoting Amazing Events
          </h1>
          <p className="text-white/85 text-lg mt-4 max-w-xl">
            Promote Events. Earn Rewards. Share your link, spread the word, and earn
            commission on every ticket you drive.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 mt-7">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-white text-xs font-bold">
              <TrendingUp className="w-3.5 h-3.5" /> {cards.length} live campaign
              {cards.length === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-white text-xs font-bold">
              <Wallet className="w-3.5 h-3.5" /> Get paid after each event
            </span>
            {user && (
              <Link
                href="/dashboard/amplify"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-[#E62F12] text-xs font-bold hover:bg-white/90 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" /> My Amplify Dashboard
              </Link>
            )}
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-10">
        {/* Smart Match recommendations (logged-in only; self-defensive). */}
        {user && (
          <RecommendedCampaigns
            userId={user.id}
            joinedCampaignIds={joinedCampaignIds}
            ownEventCampaignIds={ownEventCampaignIds}
            loggedIn
          />
        )}

        <MarketplaceGrid
          cards={cards}
          joinedCampaignIds={joinedCampaignIds}
          ownEventCampaignIds={ownEventCampaignIds}
          loggedIn={!!user}
        />
      </main>

      <Footer theme="light" />
    </div>
  );
}
