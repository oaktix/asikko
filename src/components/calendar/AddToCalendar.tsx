"use client";

import { useState, useRef, useEffect } from "react";
import { CalendarPlus, ChevronDown } from "lucide-react";
import {
  buildICS,
  googleCalendarUrl,
  outlookCalendarUrl,
  type CalendarEventInput,
} from "@/lib/calendar/ics";

interface AddToCalendarProps {
  /** Stable id (ticket_ref or order number) for the VEVENT UID. */
  uid: string;
  title: string;
  /** ISO start date string. */
  start: string;
  /** ISO end date string (optional — defaults to start + 2h). */
  end?: string | null;
  location?: string | null;
  url?: string | null;
  organizer?: string | null;
  description?: string | null;
  /**
   * When provided, the Apple/.ics option links to this auth-gated server route
   * (e.g. /api/calendar/<ticketRef>) instead of generating a client-side blob.
   * Falls back to a client-built blob download when omitted.
   */
  icsHref?: string | null;
  /** Visual variant — "light" for white card surfaces, "dark" for glass cards. */
  variant?: "light" | "dark";
  className?: string;
}

export default function AddToCalendar({
  uid,
  title,
  start,
  end,
  location,
  url,
  organizer,
  description,
  icsHref,
  variant = "light",
  className = "",
}: AddToCalendarProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const startDate = start ? new Date(start) : null;
  if (!startDate || isNaN(startDate.getTime())) return null;

  const input: CalendarEventInput = {
    uid,
    title,
    description: description ?? null,
    location: location ?? null,
    start: startDate,
    end: end ? new Date(end) : null,
    url: url ?? null,
    organizer: organizer ?? null,
  };

  const handleApple = () => {
    if (icsHref) {
      window.open(icsHref, "_blank");
      setOpen(false);
      return;
    }
    // Client-side blob fallback (no server route supplied).
    const blob = new Blob([buildICS(input)], { type: "text/calendar;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `${title.replace(/[^a-z0-9-]/gi, "-").toLowerCase()}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(href);
    setOpen(false);
  };

  const isDark = variant === "dark";
  const triggerCls = isDark
    ? "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
    : "border-zinc-200 bg-white text-zinc-700 hover:border-indigo-300 hover:text-indigo-600";
  const menuCls = isDark
    ? "border-white/10 bg-zinc-900 text-zinc-200"
    : "border-zinc-200 bg-white text-zinc-700";
  const itemCls = isDark ? "hover:bg-white/10" : "hover:bg-zinc-50";

  return (
    <div ref={ref} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition-colors ${triggerCls}`}
      >
        <CalendarPlus className="h-4 w-4" />
        Add to Calendar
        <ChevronDown className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          className={`absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-xl border shadow-xl ${menuCls}`}
        >
          <a
            href={googleCalendarUrl(input)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className={`block px-4 py-2.5 text-sm font-semibold transition-colors ${itemCls}`}
          >
            Google Calendar
          </a>
          <button
            type="button"
            onClick={handleApple}
            className={`block w-full px-4 py-2.5 text-left text-sm font-semibold transition-colors ${itemCls}`}
          >
            Apple Calendar (.ics)
          </button>
          <a
            href={outlookCalendarUrl(input)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className={`block px-4 py-2.5 text-sm font-semibold transition-colors ${itemCls}`}
          >
            Outlook
          </a>
        </div>
      )}
    </div>
  );
}
