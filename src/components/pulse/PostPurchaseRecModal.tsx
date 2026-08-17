"use client";

import Link from "next/link";
import { Ticket, Sparkles } from "lucide-react";
import { format } from "date-fns";
import { Modal } from "@/components/ui/Modal";

export interface PostPurchaseRec {
  slug?: string | null;
  title: string;
  featured_image?: string | null;
  start_date?: string | null;
  category?: string | null;
}

/**
 * Asikko Pulse — post-purchase recommendation modal. Celebratory, premium tone
 * shown right after a successful ticket purchase. Renders a few recommended
 * events linking to their detail pages, plus a "No thanks" dismiss.
 */
export default function PostPurchaseRecModal({
  open,
  onClose,
  recommendations,
}: {
  open: boolean;
  onClose: () => void;
  recommendations: PostPurchaseRec[];
}) {
  const recs = (recommendations || []).slice(0, 4);
  if (recs.length === 0) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      className="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-500" />
          You might also love…
        </span>
      }
    >
      <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-5 leading-relaxed">
        You&apos;re all set! While you&apos;re here, here are a few more events we think
        you&apos;ll enjoy.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {recs.map((rec, i) => (
          <Link
            key={rec.slug ? `${rec.slug}-${i}` : i}
            href={rec.slug ? `/events/${rec.slug}` : "#"}
            onClick={onClose}
            className="block group rounded-xl overflow-hidden border border-zinc-200 dark:border-white/10 hover:border-indigo-500/40 transition-colors"
          >
            <div className="relative h-28 w-full bg-zinc-800 overflow-hidden">
              {rec.featured_image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={rec.featured_image}
                  alt={rec.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              ) : (
                <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
                  <Ticket className="w-6 h-6 text-zinc-700" />
                </div>
              )}
              {rec.category && (
                <div className="absolute top-2 left-2 px-2 py-0.5 bg-black/55 backdrop-blur-md rounded text-[9px] font-bold text-zinc-200 uppercase tracking-wider">
                  {rec.category}
                </div>
              )}
            </div>
            <div className="p-3">
              <h3 className="font-bold text-sm text-zinc-800 dark:text-zinc-100 line-clamp-1">
                {rec.title}
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                {rec.start_date ? format(new Date(rec.start_date), "MMM d, yyyy") : "TBA"}
              </p>
            </div>
          </Link>
        ))}
      </div>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="press px-4 py-2 rounded-xl text-sm font-bold text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          No thanks
        </button>
      </div>
    </Modal>
  );
}
