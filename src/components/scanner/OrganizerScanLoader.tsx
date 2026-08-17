"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

/**
 * Lazy loader for the organizer scanner. The scanner pulls in `html5-qrcode`
 * (heavy, camera-only) plus the offline scan engine — none of which is needed
 * on the server or until this route renders. Loading it via `next/dynamic`
 * with `ssr: false` keeps it out of the shared bundle and off the SSR path.
 */
const OrganizerScanClient = dynamic(
  () => import("@/components/scanner/OrganizerScanClient"),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
        <p className="text-sm font-medium">Loading scanner…</p>
      </div>
    ),
  }
);

export default function OrganizerScanLoader({
  eventId,
  eventTitle,
}: {
  eventId: string;
  eventTitle: string;
}) {
  return <OrganizerScanClient eventId={eventId} eventTitle={eventTitle} />;
}
