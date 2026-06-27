import Link from "next/link";
import { ArrowRight, Ticket } from "lucide-react";
import { format } from "date-fns";

interface RailEvent {
  id: string;
  title: string;
  slug?: string | null;
  category?: string | null;
  start_date?: string | null;
  featured_image?: string | null;
}

/**
 * Asikko Pulse — shared presentational rail of event cards. Server component
 * (no client interactivity). Renders a responsive grid of cards mirroring the
 * homepage archive card styling. Returns null when there are no events so
 * sections that wrap it stay clean on empty data.
 */
export default function PulseRail({
  title,
  subtitle,
  events,
  reasonByEventId,
  viewAllHref,
}: {
  title: string;
  subtitle?: string;
  events: RailEvent[];
  /** Optional reason chip shown on each card, keyed by event id. */
  reasonByEventId?: Record<string, string | undefined>;
  viewAllHref?: string;
}) {
  if (!events || events.length === 0) return null;

  return (
    <div data-reveal className="w-full mb-16 relative z-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8">
        <div>
          <h2 className="text-2xl md:text-3xl font-bold font-heading text-indigo-500 tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5">{subtitle}</p>
          )}
        </div>
        {viewAllHref && (
          <Link
            href={viewAllHref}
            className="flex items-center gap-1.5 text-indigo-500 hover:text-indigo-600 transition-colors font-bold text-sm mt-4 sm:mt-0 group"
          >
            View all <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 stagger">
        {events.map((event) => {
          const reason = reasonByEventId?.[event.id];
          return (
            <Link
              href={event.slug ? `/events/${event.slug}` : "#"}
              key={event.id}
              className="block group"
            >
              <div className="glass-card overflow-hidden h-full flex flex-col border border-zinc-200/50 dark:border-white/5 hover:border-indigo-500/30 transition-colors hover:shadow-md hover:shadow-indigo-500/5">
                <div className="relative h-40 w-full bg-zinc-800 overflow-hidden shrink-0">
                  {event.featured_image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={event.featured_image}
                      alt={event.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full bg-zinc-900 flex items-center justify-center">
                      <Ticket className="w-8 h-8 text-zinc-700" />
                    </div>
                  )}
                  {event.category && (
                    <div className="absolute top-2 left-2 px-2 py-1 bg-black/55 backdrop-blur-md rounded text-[10px] font-bold text-zinc-200 uppercase tracking-wider">
                      {event.category}
                    </div>
                  )}
                </div>
                <div className="p-4 flex flex-col flex-1">
                  <h3 className="font-bold text-sm text-zinc-800 dark:text-zinc-200 line-clamp-1 mb-1">
                    {event.title}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {event.start_date ? format(new Date(event.start_date), "MMM d, yyyy") : "TBA"}
                  </p>
                  {reason && (
                    <span className="mt-2 inline-flex w-fit items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                      {reason}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
