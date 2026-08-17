"use client";

import { useEffect } from "react";
import { attachToRegistration } from "@/lib/mobile/pwa/update-manager";

/** Periodic background poll for a new service worker (every 30 min). */
const UPDATE_POLL_MS = 30 * 60 * 1000;
/** Throttle: at most one update() check per this window. */
const MIN_CHECK_GAP_MS = 30 * 1000;

/**
 * Registers the hand-written service worker at `/sw.js` once the window has
 * loaded, wires the update-manager lifecycle listeners, and keeps checking for
 * new builds.
 *
 * Why the extra checks: `registration.update()` is what makes the browser
 * re-fetch `sw.js` and fire `updatefound` → the "new version" prompt. Calling
 * it only on initial load works on iOS (standalone PWAs cold-start on reopen)
 * but NOT on Android, where the installed PWA stays resident and resumes
 * without a fresh page load — so the prompt never appeared there. We now also
 * re-check when the app is foregrounded (visibilitychange), on window focus,
 * and on a periodic poll. All checks are throttled and skipped when offline.
 *
 * Registers in both production and development (the SW never caches `/api/*` or
 * auth, so dev stays predictable). Renders nothing. SSR-safe: all work happens
 * inside `useEffect` and is feature-detected.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    let cancelled = false;
    let reg: ServiceWorkerRegistration | null = null;
    let lastCheck = 0;
    let intervalId: ReturnType<typeof setInterval> | undefined;

    const checkForUpdate = () => {
      if (!reg) return;
      // Don't waste a request while offline — the SW can't change anyway.
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const now = Date.now();
      if (now - lastCheck < MIN_CHECK_GAP_MS) return;
      lastCheck = now;
      // Forces a byte-comparison re-fetch of /sw.js; fires `updatefound` (→ the
      // update prompt) when the deployed worker changed.
      void reg.update().catch(() => {});
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") checkForUpdate();
    };

    const register = async () => {
      try {
        reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        if (cancelled) return;
        attachToRegistration(reg);
        // Proactive check on load.
        lastCheck = Date.now();
        void reg.update().catch(() => {});
        // Re-check whenever the app is brought back to the foreground or regains
        // focus (covers Android PWAs that resume without a full reload), plus a
        // periodic poll for long-lived sessions.
        document.addEventListener("visibilitychange", onVisibilityChange);
        window.addEventListener("focus", checkForUpdate);
        intervalId = setInterval(checkForUpdate, UPDATE_POLL_MS);
      } catch {
        /* registration failed — app still works online */
      }
    };

    if (document.readyState === "complete") {
      void register();
    } else {
      window.addEventListener("load", register, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", register);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", checkForUpdate);
      if (intervalId) clearInterval(intervalId);
    };
  }, []);

  return null;
}
