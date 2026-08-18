"use client";

import { Copy, Tag, Download, Share2 } from "lucide-react";
import { toast } from "sonner";

/**
 * Asikko Amplify — per-campaign affiliate actions (client).
 *
 * Copy Link, Copy Promo Code, Download Event Artwork, Share (Web Share API with
 * a copy fallback). All actions surface a sonner toast.
 */
export default function CampaignActions({
  link,
  promoCode,
  artworkUrl,
  eventTitle,
}: {
  link: string;
  promoCode: string;
  artworkUrl: string | null;
  eventTitle: string;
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
      title: eventTitle,
      text: `Check out ${eventTitle} on ASIKKO`,
      url: link,
    };
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {
        /* user cancelled — no toast */
      }
    } else {
      await copy(link, "Link");
    }
  };

  const btn =
    "inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold border border-[#8155AD] dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-[#9432F9]/40 hover:text-[#9432F9] transition-colors active:scale-[0.97]";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={() => copy(link, "Link")} className={btn}>
        <Copy className="w-3.5 h-3.5" /> Copy Link
      </button>
      <button onClick={() => copy(promoCode, "Promo code")} className={btn}>
        <Tag className="w-3.5 h-3.5" /> {promoCode}
      </button>
      {artworkUrl && (
        <a
          href={artworkUrl}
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
  );
}
