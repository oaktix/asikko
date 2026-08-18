"use client";

/* eslint-disable @next/next/no-img-element */
import * as React from "react";
import {
  Copy,
  Tag,
  Download,
  Share2,
  MousePointerClick,
  Ticket,
  TrendingUp,
  Banknote,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import type { CampaignPerformance } from "@/lib/referrals/dashboard";

/**
 * Asikko Amplify — one campaign's performance row on the affiliate dashboard.
 *
 * Client component: owns the Copy Link / Copy Promo / Download Artwork / Share
 * interactions (sonner toasts; Web Share API with copy fallback). The
 * server-rendered leaderboard for this campaign is passed in as `leaderboard`.
 * Never exposes other affiliates' codes — only this affiliate's own row data.
 */
export default function AffiliateCampaignRow({
  perf,
  leaderboard,
}: {
  perf: CampaignPerformance;
  leaderboard?: React.ReactNode;
}) {
  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Couldn't copy — please copy manually");
    }
  };

  const share = async () => {
    const shareData = {
      title: perf.eventTitle,
      text: `Check out ${perf.eventTitle} on ASIKKO`,
      url: perf.link,
    };
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {
        /* user cancelled — no toast */
      }
    } else {
      await copy(perf.link, "Link");
    }
  };

  const btn =
    "inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold border border-[#80B0EC] dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-[#0249E1]/40 hover:text-[#0249E1] transition-colors active:scale-[0.97]";

  return (
    <div className="rounded-2xl border border-[#80B0EC] dark:border-white/10 bg-white dark:bg-zinc-900 overflow-hidden">
      {/* Banner + title */}
      <div className="flex items-stretch gap-0">
        <div className="w-28 sm:w-40 shrink-0 bg-gradient-to-br from-zinc-800 to-zinc-950 relative">
          {perf.featuredImage ? (
            <img
              src={perf.featuredImage}
              alt={perf.eventTitle}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-3xl opacity-20">🎟️</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm leading-snug line-clamp-2">
                {perf.eventTitle}
              </h3>
              <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0249E1]/10 text-[#0249E1] text-[11px] font-extrabold">
                Earn {perf.commissionLabel}
              </span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button onClick={() => copy(perf.link, "Link")} className={btn}>
              <Copy className="w-3.5 h-3.5" /> Copy Link
            </button>
            <button onClick={() => copy(perf.promoCode, "Promo code")} className={btn}>
              <Tag className="w-3.5 h-3.5" /> {perf.promoCode}
            </button>
            {perf.featuredImage && (
              <a
                href={perf.featuredImage}
                download
                target="_blank"
                rel="noopener noreferrer"
                className={btn}
              >
                <Download className="w-3.5 h-3.5" /> Artwork
              </a>
            )}
            <button onClick={share} className={btn}>
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-t border-[#80B0EC] dark:border-white/10 divide-x divide-[#80B0EC] dark:divide-white/10">
        <Metric
          icon={<MousePointerClick className="w-3.5 h-3.5" />}
          label="Clicks"
          value={perf.clicks.toLocaleString()}
        />
        <Metric
          icon={<Ticket className="w-3.5 h-3.5" />}
          label="Tickets Sold"
          value={perf.ticketsSold.toLocaleString()}
        />
        <Metric
          icon={<TrendingUp className="w-3.5 h-3.5" />}
          label="Conv. Rate"
          value={`${perf.conversionRate}%`}
        />
        <Metric
          icon={<Banknote className="w-3.5 h-3.5" />}
          label="Revenue"
          value={`₦${perf.revenue.toLocaleString()}`}
        />
        <Metric
          icon={<Clock className="w-3.5 h-3.5 text-amber-500" />}
          label="Pending"
          value={`₦${perf.pendingCommission.toLocaleString()}`}
        />
        <Metric
          icon={<Banknote className="w-3.5 h-3.5 text-emerald-500" />}
          label="Withdrawable"
          value={`₦${perf.withdrawableCommission.toLocaleString()}`}
        />
      </div>

      {/* Leaderboard (server-rendered) */}
      {leaderboard && (
        <div className="p-4 border-t border-[#80B0EC] dark:border-white/10">{leaderboard}</div>
      )}
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="px-3 py-2.5">
      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-zinc-400">
        {icon} {label}
      </p>
      <p className="mt-0.5 text-sm font-extrabold text-zinc-900 dark:text-zinc-100 tabular-nums">
        {value}
      </p>
    </div>
  );
}
