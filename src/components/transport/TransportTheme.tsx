import Link from "next/link";
import { HiArrowRight, HiQrCode } from "react-icons/hi2";

/** A sample boarding pass for the explainer pages. */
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
            Explore transport websites <HiArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <BoardingPassPreview />
      </div>
    </section>
  );
}
