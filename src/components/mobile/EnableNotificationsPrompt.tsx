"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isQuietRoute } from "./quietRoutes";
import { BellRing, X } from "lucide-react";
import Button from "@/components/ui/Button";
import {
  isPushSupported,
  getPermission,
  getSubscription,
  getVapidPublicKey,
  subscribe as subscribePush,
} from "@/lib/mobile/push/push-client";

/**
 * One-tap "Enable notifications" prompt for logged-in users. Mounted in the
 * dashboard shell (so a session exists for /api/push/subscribe). Browsers never
 * auto-prompt for notification permission, so this card is the deliberate,
 * discoverable opt-in: tapping "Turn on" requests permission and registers the
 * push subscription.
 *
 * Shows only when push is genuinely available (supported browser + a VAPID key),
 * permission isn't already granted/denied, the user isn't already subscribed,
 * and it hasn't been dismissed this session. iOS shows it only once Asikko is
 * installed to the Home Screen (push needs standalone there).
 */
export default function EnableNotificationsPrompt() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = isPushSupported() && !!getVapidPublicKey();
      if (!supported) return;
      // Already decided (granted+subscribed, or blocked) → don't nag.
      if (getPermission() === "denied") return;
      const sub = await getSubscription();
      if (cancelled) return;
      if (sub) return; // already subscribed on this device
      setShow(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!show || dismissed || isQuietRoute(pathname)) return null;

  const handleEnable = async () => {
    setBusy(true);
    try {
      const sub = await subscribePush();
      // Whether granted or declined, don't keep showing it this session.
      setShow(false);
      void sub;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-[calc(9rem+var(--safe-bottom,0px))] z-40 flex justify-center px-4 sm:bottom-24">
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-[#E0DAD0] bg-[#F5F0E8] p-4 shadow-xl dark:border-white/10 dark:bg-zinc-950">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FF3D1F]/10 text-[#FF3D1F]">
          <BellRing className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            Turn on notifications
          </p>
          <p className="text-xs text-zinc-500">
            Get instant alerts for tickets, transfers and updates from Asikko.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="sm" variant="flame" loading={busy} onClick={handleEnable}>
            Turn on
          </Button>
          <button
            type="button"
            aria-label="Dismiss notifications prompt"
            onClick={() => setDismissed(true)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-black/[0.04] hover:text-zinc-600 dark:hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
