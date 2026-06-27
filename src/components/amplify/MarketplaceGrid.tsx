"use client";

import { useMemo, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import CampaignCard from "./CampaignCard";
import { EmptyState } from "@/components/ui/EmptyState";
import type { CampaignCardData } from "@/lib/referrals/marketplace";

/**
 * Asikko Amplify — client-side filterable marketplace grid.
 *
 * Filtering + sorting happen over the server-fetched set (capped at 200 — see
 * getMarketplaceCampaigns). For v1 this is plenty; a future iteration can push
 * filters into the query when the catalogue outgrows the cap.
 */

type SortKey =
  | "trending"
  | "highest_commission"
  | "highest_earning"
  | "soonest";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "trending", label: "Trending" },
  { key: "highest_commission", label: "Highest Commission" },
  { key: "highest_earning", label: "Highest Earning Potential" },
  { key: "soonest", label: "Event Date" },
];

const CATEGORIES = [
  "Music",
  "Comedy",
  "Business",
  "Religious",
  "Sports",
  "Festival",
  "Conference",
];

export default function MarketplaceGrid({
  cards,
  joinedCampaignIds,
  ownEventCampaignIds,
  loggedIn,
}: {
  cards: CampaignCardData[];
  joinedCampaignIds: string[];
  ownEventCampaignIds: string[];
  loggedIn: boolean;
}) {
  const [sort, setSort] = useState<SortKey>("trending");
  const [category, setCategory] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const joinedSet = useMemo(() => new Set(joinedCampaignIds), [joinedCampaignIds]);
  const ownSet = useMemo(() => new Set(ownEventCampaignIds), [ownEventCampaignIds]);

  // City options from the data (venue_details.city), deduped + sorted.
  const cities = useMemo(() => {
    const s = new Set<string>();
    for (const c of cards) if (c.city) s.add(c.city);
    return Array.from(s).sort();
  }, [cards]);

  const filtered = useMemo(() => {
    let list = cards.slice();

    if (category) {
      const cat = category.toLowerCase();
      list = list.filter((c) => (c.category || "").toLowerCase().includes(cat));
    }
    if (city) {
      list = list.filter((c) => c.city === city);
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.eventTitle.toLowerCase().includes(q) ||
          c.organizerName.toLowerCase().includes(q),
      );
    }

    switch (sort) {
      case "highest_commission":
        // Percentage campaigns rank by %, fixed by ₦ — sort within type, % first.
        list.sort((a, b) => {
          const aPct = a.commissionType === "percentage";
          const bPct = b.commissionType === "percentage";
          if (aPct !== bPct) return aPct ? -1 : 1;
          return b.commissionValue - a.commissionValue;
        });
        break;
      case "highest_earning":
        list.sort((a, b) => b.earningPotential - a.earningPotential);
        break;
      case "soonest":
        list.sort((a, b) => {
          const at = a.startDate ? new Date(a.startDate).getTime() : Infinity;
          const bt = b.startDate ? new Date(b.startDate).getTime() : Infinity;
          return at - bt;
        });
        break;
      case "trending":
      default:
        list.sort((a, b) => b.affiliateCount - a.affiliateCount);
        break;
    }
    return list;
  }, [cards, sort, category, city, query]);

  return (
    <div>
      {/* Filter bar */}
      <div className="sticky top-16 z-20 -mx-6 px-6 py-4 bg-[#F5F0E8]/85 dark:bg-[#0D0D0D]/85 backdrop-blur border-b border-[#E0DAD0] dark:border-white/10 mb-8">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search events or organizers"
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF3D1F]/30"
              />
            </div>
            <div className="relative inline-flex items-center">
              <SlidersHorizontal className="absolute left-3 w-4 h-4 text-zinc-400 pointer-events-none" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="h-10 pl-9 pr-8 rounded-xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#FF3D1F]/30 appearance-none cursor-pointer"
              >
                {SORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            {cities.length > 0 && (
              <select
                value={city ?? ""}
                onChange={(e) => setCity(e.target.value || null)}
                className="h-10 px-3 pr-8 rounded-xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#FF3D1F]/30 appearance-none cursor-pointer"
              >
                <option value="">All Cities</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Category chips */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setCategory(null)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                category === null
                  ? "bg-[#FF3D1F] text-white"
                  : "bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-[#FF3D1F]/40"
              }`}
            >
              All
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(category === cat ? null : cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  category === cat
                    ? "bg-[#FF3D1F] text-white"
                    : "bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-[#FF3D1F]/40"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No campaigns match your filters"
          description="Try clearing a filter or check back soon — new campaigns launch all the time."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((card) => (
            <CampaignCard
              key={card.campaignId}
              card={card}
              loggedIn={loggedIn}
              joined={joinedSet.has(card.campaignId)}
              isOwnEvent={ownSet.has(card.campaignId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
