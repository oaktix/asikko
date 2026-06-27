import { Trophy, Crown } from "lucide-react";
import type { CampaignLeaderboard as CampaignLeaderboardData } from "@/lib/referrals/dashboard";

/**
 * Asikko Amplify — per-campaign leaderboard (server-rendered).
 *
 * Shows the Top 3 promoters (by tickets sold, then revenue) for a campaign plus
 * the viewing affiliate's own position. Only display names + aggregate counts
 * are exposed (computed service-side in getCampaignLeaderboards) — never buyer
 * data or other affiliates' codes.
 */

const MEDALS = ["🥇", "🥈", "🥉"];

export default function CampaignLeaderboard({
  leaderboard,
}: {
  leaderboard: CampaignLeaderboardData;
}) {
  const { top, yourPosition, yourRow } = leaderboard;
  const youAreInTop = top.some((r) => r.isYou);

  if (top.length === 0) {
    return (
      <div className="rounded-xl border border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-900 p-4">
        <div className="flex items-center gap-2 mb-1">
          <Trophy className="w-4 h-4 text-amber-500" />
          <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Leaderboard</h4>
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          No sales yet — be the first promoter to make the board.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-900 p-4">
      <div className="flex items-center gap-2 mb-3">
        <Trophy className="w-4 h-4 text-amber-500" />
        <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Top Promoters</h4>
      </div>

      <ol className="space-y-1.5">
        {top.map((row, i) => (
          <li
            key={`${row.affiliateId}-${i}`}
            className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
              row.isYou
                ? "bg-[#FF3D1F]/10 font-bold text-[#E62F12]"
                : "text-zinc-700 dark:text-zinc-300"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-5 text-center">{MEDALS[i] ?? i + 1}</span>
              <span className="truncate">
                {row.isYou ? "You" : row.name}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">
              {row.ticketsSold} sold
            </span>
          </li>
        ))}
      </ol>

      {/* Your position when you're not already on the visible board. */}
      {!youAreInTop && yourPosition && yourRow && (
        <div className="mt-2 pt-2 border-t border-[#E0DAD0] dark:border-white/10">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FF3D1F]/10 px-2.5 py-1.5 text-xs font-bold text-[#E62F12]">
            <span className="flex items-center gap-2 min-w-0">
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">You · #{yourPosition}</span>
            </span>
            <span className="shrink-0 tabular-nums">{yourRow.ticketsSold} sold</span>
          </div>
        </div>
      )}
    </div>
  );
}
