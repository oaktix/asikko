"use client";

import { useCallback, useEffect, useState } from "react";

/** The non-standard `beforeinstallprompt` event (Chromium). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const ENGAGEMENT_KEY = "asikko_pwa_engagement";
const INSTALL_KEY = "asikko_pwa_install";
/** Show the smart prompt only after this many engagement points. */
export const ENGAGEMENT_THRESHOLD = 3;

interface InstallState {
  /** A native install prompt is available to fire. */
  canInstall: boolean;
  /** Fire the native prompt (Chromium) — returns true if accepted. */
  promptInstall: () => Promise<boolean>;
  /** Running as an installed app (standalone display mode). */
  isStandalone: boolean;
  /** iOS Safari — needs the A2HS instructions sheet (no native prompt). */
  isIOS: boolean;
  /** User dismissed the smart prompt (persisted). */
  dismissed: boolean;
  dismiss: () => void;
  /** Engagement threshold reached (smart prompt may show). */
  engaged: boolean;
}

function readEngagement(): number {
  if (typeof window === "undefined") return 0;
  const raw = window.localStorage.getItem(ENGAGEMENT_KEY);
  const n = raw ? parseInt(raw, 10) : 0;
  return Number.isFinite(n) ? n : 0;
}

/** Bump the engagement score. Call on meaningful actions (purchase, etc.). */
export function recordEngagement(points = 1): void {
  if (typeof window === "undefined") return;
  const next = readEngagement() + points;
  window.localStorage.setItem(ENGAGEMENT_KEY, String(next));
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mql = window.matchMedia?.("(display-mode: standalone)").matches;
  // iOS legacy flag.
  const iosStandalone = (
    window.navigator as unknown as { standalone?: boolean }
  ).standalone;
  return Boolean(mql || iosStandalone);
}

function detectIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIOSDevice = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ reports as Mac; detect via touch.
  const isIPadOS =
    navigator.platform === "MacIntel" &&
    (navigator as unknown as { maxTouchPoints?: number }).maxTouchPoints != null &&
    (navigator as unknown as { maxTouchPoints: number }).maxTouchPoints > 1;
  return isIOSDevice || isIPadOS;
}

export function useInstallPrompt(): InstallState {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  // Lazy initializers read browser APIs once on the client (SSR → false). This
  // keeps the values out of the effect body (no set-state-in-effect).
  const [isStandalone, setIsStandalone] = useState(detectStandalone);
  const [isIOS] = useState(detectIOS);
  // Dismissal is session-only (in-memory) so the prompt returns on the next
  // visit — the product wants "Install Asikko" shown on every visit until the
  // app is actually installed.
  const [dismissed, setDismissed] = useState(false);
  const [engaged] = useState(() => readEngagement() >= ENGAGEMENT_THRESHOLD);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setDeferred(null);
      window.localStorage.setItem(INSTALL_KEY, "installed");
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    const mql = window.matchMedia?.("(display-mode: standalone)");
    const onDisplayChange = () => setIsStandalone(detectStandalone());
    mql?.addEventListener?.("change", onDisplayChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      mql?.removeEventListener?.("change", onDisplayChange);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    if (!deferred) return false;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    if (choice.outcome === "accepted") {
      if (typeof window !== "undefined")
        window.localStorage.setItem(INSTALL_KEY, "installed");
      return true;
    }
    return false;
  }, [deferred]);

  const dismiss = useCallback(() => {
    // In-memory only — do NOT persist, so the prompt reappears on the next visit.
    setDismissed(true);
  }, []);

  return {
    canInstall: Boolean(deferred) && !isStandalone,
    promptInstall,
    isStandalone,
    isIOS,
    dismissed,
    dismiss,
    engaged,
  };
}
