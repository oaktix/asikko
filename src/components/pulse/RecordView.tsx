"use client";

import { useEffect } from "react";

/**
 * Asikko Pulse — fire-and-forget recently-viewed recorder. Renders nothing.
 * On mount, POSTs the event id to /api/pulse/view. Errors are swallowed; this
 * must never disturb the page. Append-only, so a double-insert is harmless.
 */
export default function RecordView({ eventId }: { eventId?: string | null }) {
  useEffect(() => {
    if (!eventId) return;
    try {
      fetch("/api/pulse/view", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      /* ignore */
    }
  }, [eventId]);

  return null;
}
