"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Bell, Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface FollowButtonProps {
  organizerId: string;
  initialFollowing: boolean;
  initialCount?: number;
  currentUserId?: string | null;
  /** Organizer display name, used in the success toast. */
  organizerName?: string;
  size?: "sm" | "lg";
  showCount?: boolean;
  className?: string;
}

/**
 * Asikko Pulse follow pill. Distinct from the save/like Heart — uses
 * UserPlus / Bell. Optimistic toggle reconciled with the server response.
 */
export default function FollowButton({
  organizerId,
  initialFollowing,
  initialCount = 0,
  currentUserId,
  organizerName,
  size = "lg",
  showCount = false,
  className,
}: FollowButtonProps) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [count, setCount] = useState(initialCount);
  const [pending, setPending] = useState(false);

  // Guard: never let a user follow their own organizer profile.
  const isSelf = !!currentUserId && currentUserId === organizerId;
  if (isSelf) return null;

  const handleClick = async () => {
    if (!currentUserId) {
      router.push(
        `/login?message=${encodeURIComponent("Please log in to follow this organizer.")}`,
      );
      return;
    }
    if (pending) return;

    const prevFollowing = following;
    const prevCount = count;
    const nextFollowing = !prevFollowing;

    // Optimistic update.
    setFollowing(nextFollowing);
    setCount((c) => Math.max(0, c + (nextFollowing ? 1 : -1)));
    setPending(true);

    try {
      const res = await fetch("/api/pulse/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizerId, action: "toggle" }),
      });
      if (!res.ok) throw new Error("Request failed");
      const data = (await res.json()) as { following: boolean; followerCount: number };

      // Reconcile with server truth.
      setFollowing(data.following);
      setCount(data.followerCount);

      if (data.following) {
        toast.success(organizerName ? `Following ${organizerName}` : "Following");
      } else {
        toast.success("Unfollowed");
      }
    } catch {
      // Revert on error.
      setFollowing(prevFollowing);
      setCount(prevCount);
      toast.error("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  };

  const isSm = size === "sm";

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        aria-pressed={following}
        aria-label={following ? "Unfollow organizer" : "Follow organizer"}
        className={cn(
          "press inline-flex items-center justify-center gap-1.5 rounded-full font-bold transition-all active:scale-95 cursor-pointer disabled:opacity-70",
          isSm ? "px-3.5 py-1.5 text-xs" : "px-5 py-2.5 text-sm",
          following
            ? "bg-[#FF3D1F] text-white border border-[#FF3D1F] hover:bg-[#E02C10]"
            : "bg-transparent text-[#FF3D1F] border border-[#FF3D1F]/40 hover:border-[#FF3D1F] hover:bg-[#FF3D1F]/5",
          className,
        )}
      >
        {following ? (
          <>
            <Check className={isSm ? "w-3.5 h-3.5" : "w-4 h-4"} />
            Following
          </>
        ) : (
          <>
            <UserPlus className={isSm ? "w-3.5 h-3.5" : "w-4 h-4"} />
            Follow
          </>
        )}
      </button>

      {showCount && (
        <span
          className={cn(
            "inline-flex items-center gap-1 font-semibold text-zinc-500 dark:text-zinc-400",
            isSm ? "text-xs" : "text-sm",
          )}
        >
          <Bell className={isSm ? "w-3 h-3" : "w-3.5 h-3.5"} />
          {count.toLocaleString()} {count === 1 ? "follower" : "followers"}
        </span>
      )}
    </div>
  );
}
