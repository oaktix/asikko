"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Rocket, Check, ArrowRight, Loader2 } from "lucide-react";

/**
 * Asikko Amplify — Join Campaign button (client).
 *
 * Three states:
 *  - not logged in → routes to /login?next=/amplify
 *  - already joined → "Joined ✓ / View" link to the affiliate dashboard
 *  - joinable → POSTs /api/amplify/join, then surfaces the link + routes to the
 *    affiliate dashboard. Self-affiliate (own event) is disabled up-front.
 */
export default function JoinCampaignButton({
  campaignId,
  loggedIn,
  alreadyJoined,
  isOwnEvent,
}: {
  campaignId: string;
  loggedIn: boolean;
  alreadyJoined: boolean;
  isOwnEvent: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [joined, setJoined] = useState(alreadyJoined);

  const baseClass =
    "inline-flex items-center justify-center gap-1.5 w-full h-11 px-5 rounded-full text-xs font-bold tracking-tight transition-all duration-150 active:scale-[0.97] select-none cursor-pointer";

  if (isOwnEvent) {
    return (
      <span className={`${baseClass} bg-zinc-100 dark:bg-zinc-800 text-zinc-400 cursor-default`}>
        Your event
      </span>
    );
  }

  if (joined) {
    return (
      <button
        onClick={() => router.push("/dashboard/amplify")}
        className={`${baseClass} bg-bamboo-500/12 text-bamboo-600 dark:text-bamboo-400 hover:bg-bamboo-500/20`}
      >
        <Check className="w-4 h-4" /> Joined · View
      </button>
    );
  }

  const handleJoin = async () => {
    if (!loggedIn) {
      router.push("/login?next=/amplify");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/amplify/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Could not join this campaign.");
        setLoading(false);
        return;
      }
      setJoined(true);
      toast.success("You're in! Your link is ready.", {
        description: data?.promoCode ? `Promo code: ${data.promoCode}` : undefined,
      });
      router.push("/dashboard/amplify");
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleJoin}
      disabled={loading}
      className={`${baseClass} text-white shadow-sm disabled:opacity-60 disabled:pointer-events-none`}
      style={{ background: "linear-gradient(135deg,#FF3D1F,#E02C10)" }}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <>
          <Rocket className="w-4 h-4" /> {loggedIn ? "Join Campaign" : "Join to Earn"}
          <ArrowRight className="w-3.5 h-3.5" />
        </>
      )}
    </button>
  );
}
