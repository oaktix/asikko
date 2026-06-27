"use client";

import { useEffect } from "react";

/**
 * Asikko Amplify — fire-and-forget referral click recorder. Renders nothing.
 *
 * On mount, reads the affiliate code (an explicit `ref` prop, falling back to
 * the `asikko_ref` cookie set by middleware on `?ref=` links) and POSTs it once
 * to /api/amplify/click, which records a referral_clicks row. Errors are
 * swallowed; this must never disturb the page. Dedup is not critical — the
 * endpoint always returns 204 and a redelivered click is harmless analytics.
 */
export default function RefTracker({ ref }: { ref?: string | null }) {
  useEffect(() => {
    let code: string | null = ref ? ref.trim() : null;

    // Fall back to the attribution cookie (set by middleware, httpOnly:false).
    if (!code && typeof document !== "undefined") {
      const cookie = document.cookie
        .split("; ")
        .find((c) => c.startsWith("asikko_ref="))
        ?.split("=")[1];
      code = cookie ? decodeURIComponent(cookie).trim() : null;
    }

    if (!code) return;

    try {
      fetch("/api/amplify/click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      /* ignore — click tracking must never surface to the user */
    }
  }, [ref]);

  return null;
}
