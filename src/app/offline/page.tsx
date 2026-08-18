import type { Metadata } from "next";
import Link from "next/link";
import { CloudOff, Ticket } from "lucide-react";
import OfflineRetryButton from "./OfflineRetryButton";

export const metadata: Metadata = {
  title: "You're offline — ASIKKO",
  robots: { index: false, follow: false },
};

/**
 * Branded offline fallback served by the service worker when a navigation fails
 * with no connection. Static + server-rendered; the retry control is a tiny
 * client component.
 */
export default function OfflinePage() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFFFFF] px-6 py-16 text-center dark:bg-[#0D0D0D]">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-500">
        <CloudOff className="h-8 w-8" aria-hidden />
      </div>

      <h1 className="mt-6 font-heading text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
        You&apos;re offline
      </h1>

      <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
        No internet right now — but KKo&apos;s got you. Your saved{" "}
        <span className="font-bold">tickets and QR codes</span> still work from
        your phone, so you can walk right in. Reconnect to load everything else.
      </p>

      <div className="mt-8 flex flex-col items-center gap-3">
        <OfflineRetryButton />
        <Link
          href="/dashboard/tickets"
          className="inline-flex items-center gap-2 text-sm font-bold text-indigo-500 hover:text-indigo-600"
        >
          <Ticket className="h-4 w-4" aria-hidden />
          View my tickets
        </Link>
      </div>

      <p className="mt-12 font-heading text-sm font-extrabold tracking-tight">
        <span className="text-zinc-900 dark:text-[#FFFFFF]">ASI</span>
        <span className="text-[#0249E1]">KK</span>
        <span className="text-zinc-900 dark:text-[#FFFFFF]">O</span>
      </p>
    </main>
  );
}
