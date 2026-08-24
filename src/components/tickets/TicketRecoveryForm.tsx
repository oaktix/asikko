"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, CheckCircle2, ChevronDown, SearchX, MailWarning } from "lucide-react";

interface EventOption {
  id: string;
  title: string;
  start_date: string | null;
}

type Status = "idle" | "success" | "notfound" | "sendfailed";

export default function TicketRecoveryForm({ events }: { events: EventOption[] }) {
  const [eventId, setEventId] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");

  const dateLabel = (d: string | null) =>
    d ? new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    // Client-side validation — inline under each field's context.
    if (!eventId) {
      setError("Choose the event you bought tickets for.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter the email you used at checkout.");
      return;
    }

    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/tickets/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, email: email.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        found?: boolean;
        delivered?: boolean;
      };

      if (!res.ok) {
        // 400 / 429 / 500 — server gave us a human-readable reason.
        throw new Error(data.error || "Something went wrong. Please try again.");
      }

      if (data.found === false) {
        setStatus("notfound");
        return;
      }
      if (data.delivered === false) {
        setStatus("sendfailed");
        return;
      }
      setStatus("success");
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Something went wrong. Please check your connection and try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const tryAgain = () => {
    setStatus("idle");
    setError(null);
  };

  // ── Success: tickets located and emailed ───────────────────────────────────
  if (status === "success") {
    return (
      <div className="text-center py-6 space-y-4">
        <div className="w-14 h-14 mx-auto rounded-full bg-bamboo-100 dark:bg-bamboo-500/10 flex items-center justify-center">
          <CheckCircle2 className="w-7 h-7 text-bamboo-600 dark:text-bamboo-400" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-white">
            On its way
          </h2>
          <p className="text-sm text-zinc-500 mt-2 max-w-xs mx-auto leading-relaxed">
            Your tickets are in your inbox — give it a minute or two, and check your spam
            folder too.
          </p>
        </div>
        <Link
          href="/events"
          className="inline-block px-6 py-3 rounded-xl bg-[#FF3D1F] text-white font-bold text-sm hover:bg-[#E02C10] transition-colors"
        >
          Browse more events
        </Link>
      </div>
    );
  }

  // ── Not found: honest miss + self-correction checklist ─────────────────────
  if (status === "notfound") {
    return (
      <div className="py-4 space-y-5">
        <div className="rounded-2xl border border-gold-300 dark:border-gold-500/30 bg-gold-50 dark:bg-gold-500/10 p-5">
          <div className="flex items-start gap-3">
            <SearchX className="w-6 h-6 text-gold-600 dark:text-gold-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-bold font-heading text-zinc-900 dark:text-white">
                No tickets found
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                We couldn&apos;t find any active tickets for that event with this email. A quick
                double-check usually sorts it:
              </p>
              <ul className="text-sm text-zinc-600 dark:text-zinc-400 mt-3 space-y-1.5 list-disc list-inside">
                <li>Check the email for typos — or try another one you use</li>
                <li>Paid as a guest? Use the exact email on your receipt</li>
                <li>Make sure you picked the right event above</li>
              </ul>
            </div>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={tryAgain}
            className="flex-1 px-6 py-3 rounded-xl bg-[#FF3D1F] text-white font-bold text-sm hover:bg-[#E02C10] transition-colors"
          >
            Try again
          </button>
          <a
            href="mailto:hello@asikko.com"
            className="flex-1 px-6 py-3 rounded-xl border border-zinc-300 dark:border-white/10 text-zinc-700 dark:text-zinc-300 font-bold text-sm text-center hover:border-[#FF3D1F]/40 transition-colors"
          >
            Contact support
          </a>
        </div>
      </div>
    );
  }

  // ── Found but delivery failed (Resend down / key missing) ──────────────────
  if (status === "sendfailed") {
    return (
      <div className="py-4 space-y-5">
        <div className="rounded-2xl border border-gold-300 dark:border-gold-500/30 bg-gold-50 dark:bg-gold-500/10 p-5">
          <div className="flex items-start gap-3">
            <MailWarning className="w-6 h-6 text-gold-600 dark:text-gold-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-bold font-heading text-zinc-900 dark:text-white">
                Almost there
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                We found your tickets but couldn&apos;t send the email just now. This is usually
                temporary — please try again in a few minutes.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={tryAgain}
            className="flex-1 px-6 py-3 rounded-xl bg-[#FF3D1F] text-white font-bold text-sm hover:bg-[#E02C10] transition-colors"
          >
            Try again
          </button>
          <a
            href="mailto:hello@asikko.com"
            className="flex-1 px-6 py-3 rounded-xl border border-zinc-300 dark:border-white/10 text-zinc-700 dark:text-zinc-300 font-bold text-sm text-center hover:border-[#FF3D1F]/40 transition-colors"
          >
            Contact support
          </a>
        </div>
      </div>
    );
  }

  // ── Idle form ───────────────────────────────────────────────────────────────
  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/5 p-6 text-center">
        <p className="text-sm text-zinc-500 leading-relaxed">
          There are no live events to recover tickets for right now. If you believe this is a
          mistake,{" "}
          <a href="mailto:hello@asikko.com" className="text-[#FF3D1F] font-bold hover:underline">
            contact support
          </a>
          .
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="block">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-2">
          Your event
        </span>
        <div className="relative">
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="w-full appearance-none bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 pr-10 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-flame-600 dark:focus:border-flame-500 transition-colors cursor-pointer"
          >
            <option value="" disabled>
              Select the event…
            </option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
                {dateLabel(ev.start_date) ? ` — ${dateLabel(ev.start_date)}` : ""}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        <span className="text-xs text-zinc-400 mt-1.5 block">
          We only resend tickets for the event you pick — nothing else.
        </span>
      </label>

      <label className="block">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-2">
          Email you paid with
        </span>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          className="w-full bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-flame-600 dark:focus:border-flame-500 transition-colors"
        />
      </label>

      {error && (
        <p className="text-sm text-flame-600 dark:text-flame-400 font-semibold" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#FF3D1F] text-white font-bold text-sm hover:bg-[#E02C10] transition-colors disabled:opacity-60"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        Recover my tickets
      </button>

      <p className="text-[11px] text-zinc-400 text-center leading-relaxed">
        Tickets are sent only to the email you enter — we never display them on this page.
      </p>
    </form>
  );
}
