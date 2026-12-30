import Link from "next/link";
import { HiArrowRight, HiQrCode } from "react-icons/hi2";

/**
 * The transport look, shown on the explainer pages: a route line, a departure
 * board and a boarding pass. Illustrative only: the rows are sample data and
 * no live departures are read here.
 */
const SAMPLE_TRIPS = [
  { time: "06:00", day: "Mon 12 Jan", status: "Boarding soon", left: "4 seats left", fare: "₦4,500" },
  { time: "09:30", day: "Mon 12 Jan", status: "On sale", left: "18 seats left", fare: "₦4,500" },
  { time: "14:00", day: "Mon 12 Jan", status: "Last seats", left: "2 seats left", fare: "₦5,000" },
  { time: "17:45", day: "Mon 12 Jan", status: "Sold out", left: "Sold out", fare: "₦5,000" },
];

export function RouteLinePreview({ from = "Ojota, Lagos", to = "Ibadan" }: { from?: string; to?: string }) {
  return (
    <div className="relative overflow-hidden rounded-[20px] border border-[#F0C040]/25 bg-[#0B0C0D] p-6 sm:p-8">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "repeating-linear-gradient(90deg, #F0C040 0 2px, transparent 2px 14px)" }}
      />
      <div className="relative flex items-center gap-4 sm:gap-6">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#F0C040]">From</p>
          <p className="mt-1 truncate font-heading text-2xl font-black text-white sm:text-3xl">{from}</p>
        </div>
        <div className="flex flex-1 items-center" aria-hidden>
          <span className="h-3 w-3 shrink-0 rounded-full border-2 border-[#F0C040] bg-black" />
          <span className="h-px flex-1 border-t-2 border-dashed border-[#F0C040]/60" />
          <span className="mx-2 font-mono text-[10px] font-bold uppercase tracking-widest text-[#FF3D1F]">Daily</span>
          <span className="h-px flex-1 border-t-2 border-dashed border-[#F0C040]/60" />
          <span className="h-3 w-3 shrink-0 rounded-full bg-[#F0C040]" />
        </div>
        <div className="min-w-0 flex-1 text-right">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#F0C040]">To</p>
          <p className="mt-1 truncate font-heading text-2xl font-black text-white sm:text-3xl">{to}</p>
        </div>
      </div>
    </div>
  );
}

export function DepartureBoardPreview() {
  return (
    <div className="overflow-hidden rounded-[20px] border border-[#F0C040]/25 bg-[#0B0C0D]">
      <div className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-[#F0C040]/20 bg-black px-5 py-3 sm:px-6">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.3em] text-[#F0C040]">Departures</p>
        <p className="font-mono text-[11px] uppercase tracking-widest text-[#8D969E]">Times in WAT</p>
      </div>
      <ul className="divide-y divide-white/10">
        {SAMPLE_TRIPS.map((t) => (
          <li key={t.time} className="grid grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-4 sm:px-6">
            <div className="min-w-[72px]">
              <p className="font-mono text-2xl font-black tracking-tight text-[#F0C040] sm:text-3xl">{t.time}</p>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#8D969E]">{t.day}</p>
            </div>
            <div className="min-w-0">
              <span className="inline-flex rounded-full border border-[#3D6B4A]/60 bg-[#3D6B4A]/20 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#7FD39A]">
                {t.status}
              </span>
              <p className="mt-1.5 text-xs text-[#8D969E]">{t.left}</p>
            </div>
            <p className="font-heading text-lg font-black text-white">{t.fare}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BoardingPassPreview() {
  return (
    <div className="relative overflow-hidden rounded-[24px] border border-[#F0C040]/30 bg-[#0B0C0D] shadow-[0_30px_80px_-20px_rgba(240,192,64,0.18)]">
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_200px]">
        <div className="p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[#F0C040]">ASIKKO · Boarding pass</p>
            <span className="shrink-0 rotate-[-6deg] rounded-md border-2 border-[#7FD39A] px-3 py-1 font-mono text-[11px] font-black uppercase tracking-[0.2em] text-[#7FD39A]">
              Valid
            </span>
          </div>
          <div className="mt-6 flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">From</p>
              <p className="font-heading text-2xl font-black text-white">Ojota</p>
            </div>
            <div className="relative w-20 shrink-0 sm:w-28" aria-hidden>
              <span className="absolute left-0 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full border-2 border-[#F0C040] bg-black" />
              <span className="absolute left-2 right-2 top-1/2 border-t-2 border-dashed border-[#F0C040]/70" />
              <span className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-[#F0C040]" />
            </div>
            <div className="min-w-0 flex-1 text-right">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">To</p>
              <p className="font-heading text-2xl font-black text-white">Ibadan</p>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">Date</p>
              <p className="mt-1 text-sm font-bold text-white">Mon 12 Jan</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">Departs</p>
              <p className="mt-1 font-mono text-xl font-black text-[#F0C040]">06:00 <span className="text-[10px] text-[#8D969E]">WAT</span></p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">Fare</p>
              <p className="mt-1 text-sm font-bold text-white">Standard</p>
            </div>
          </div>
        </div>
        <div className="relative hidden md:block" aria-hidden>
          <div className="absolute inset-y-6 left-0 border-l-2 border-dashed border-[#F0C040]/40" />
          <span className="absolute -top-3 left-0 h-6 w-6 -translate-x-1/2 rounded-full bg-black" />
          <span className="absolute -bottom-3 left-0 h-6 w-6 -translate-x-1/2 rounded-full bg-black" />
        </div>
        <div className="flex flex-col items-center justify-center gap-3 p-6">
          <div className="grid h-36 w-36 place-items-center rounded-[14px] bg-white text-zinc-400">
            <HiQrCode className="h-20 w-20" aria-hidden />
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8D969E]">Scan at the door</p>
        </div>
      </div>
    </div>
  );
}

/** Full theme section: used on the transport explainer page. */
export function TransportThemeFull() {
  return (
    <section aria-labelledby="transport-theme-heading" className="space-y-10">
      <div className="text-center">
        <h2 id="transport-theme-heading" className="font-heading text-3xl font-extrabold tracking-tight md:text-4xl">
          See a route, end to end
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-zinc-600 dark:text-zinc-400">
          A daily timetable on one listing, the departure board passengers pick from, and the boarding pass they travel with.
        </p>
      </div>
      <RouteLinePreview />
      <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
        <DepartureBoardPreview />
        <BoardingPassPreview />
      </div>
      <p className="text-center text-xs text-zinc-500">Sample times and fares for illustration.</p>
    </section>
  );
}

/** Teaser for other explainer pages: a single card that leads to the transport page. */
export function TransportThemeTeaser() {
  return (
    <section aria-labelledby="transport-teaser-heading" className="overflow-hidden rounded-[24px] border border-[#F0C040]/25 bg-[#0B0C0D] p-8 md:p-12">
      <div className="grid gap-10 md:grid-cols-2 md:items-center">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.3em] text-[#F0C040]">Also on ASIKKO</p>
          <h2 id="transport-teaser-heading" className="mt-3 font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            Not just events. Daily transport too.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-300">
            Run a daily coach, shuttle or ferry? Sell seats on a timetable with fares and seats per trip, give every passenger a boarding pass, and set your own cancellation rules.
          </p>
          <Link
            href="/features/transport-routes"
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#F0C040] px-6 text-sm font-extrabold text-black transition-transform active:scale-[0.97]"
          >
            Explore transport tickets <HiArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <BoardingPassPreview />
      </div>
    </section>
  );
}
