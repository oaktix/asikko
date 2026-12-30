/* eslint-disable @next/next/no-img-element */
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Reveal from "@/components/ui/Reveal";
import type { Metadata } from "next";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "About ASIKKO — The ticketing OS for Africa",
  description:
    "From Yoruba, asiko means 'the right time.' ASIKKO is the ticketing operating system for Africa: events, transport routes, websites, payments and check-in in one platform.",
  openGraph: {
    title: "About ASIKKO — The ticketing OS for Africa",
    description: "Every ticket, one operating system. Built from Ibadan for the continent.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "About ASIKKO — The ticketing OS for Africa",
    description: "Every ticket, one operating system. Built from Ibadan for the continent.",
    images: ["/logo-header.png"],
  },
});

const PILLARS = [
  { emoji: "⏱", name: "Timely", desc: "Every feature gets people to the right place at the right time, whether that's a gig, a conference or a 6am bus." },
  { emoji: "🌍", name: "African-born", desc: "Built from Ibadan for the continent. Our roots are our superpower, not a limitation." },
  { emoji: "🐼", name: "Community", desc: "Pandas are social, memorable and beloved everywhere. So is ASIKKO — the platform your city can't stop talking about." },
  { emoji: "⚡", name: "Electric", desc: "We power the charged energy between a crowd and a stage, a passenger and a departure, a vendor and a brief." },
  { emoji: "🏗", name: "Infrastructure", desc: "The operating system for every kind of ticket: events, transport, websites, payments and check-in, all in one." },
  { emoji: "🎯", name: "Precision", desc: "Sharp tools for organizers and operators. Smooth flows for buyers. No friction between a great idea and a sold seat." },
];

const VOICE = [
  { word: "Electric", color: "text-[#FF3D1F]", note: "High energy, charged" },
  { word: "Warm", color: "text-[#FF3D1F]", note: "Community, belonging" },
  { word: "Sharp", color: "text-[#FF3D1F]", note: "Precise, no filler" },
  { word: "Grounded", color: "text-[#F5F0E8]", note: "African roots, global vision" },
];

export default async function AboutPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      <Navbar user={user} theme="light" />

      <main className="flex-1 w-full">
        {/* Hero */}
        <section className="relative overflow-hidden bg-[#0D0D0D] px-6 pt-36 pb-24 text-center">
          <div className="absolute left-1/2 top-1/3 -z-0 h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF3D1F]/15 blur-[120px]" />
          <div className="relative z-10 mx-auto max-w-3xl stagger">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF3D1F]/30 bg-[#FF3D1F]/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-[#FF3D1F]">
              The ticketing OS for Africa
            </span>
            <h1 className="mt-6 font-heading text-4xl font-extrabold leading-[1.05] tracking-tight text-[#F5F0E8] md:text-6xl">
              The right time for <span className="text-[#FF3D1F]">every ticket.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#F5F0E8]/70 md:text-lg">
              From Yoruba, <em className="not-italic font-semibold text-[#F5F0E8]">asiko</em> means{" "}
              <em className="not-italic font-semibold text-[#FF3D1F]">&quot;the right time.&quot;</em> We doubled the K
              because we double the moment.
            </p>
          </div>
        </section>

        <div className="mx-auto w-full max-w-5xl space-y-24 px-6 py-24">
          {/* Origin story */}
          <Reveal as="section" className="mx-auto max-w-3xl text-center">
            <h2 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">Origin</h2>
            <h3 className="mt-2 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">Why ASIKKO.</h3>
            <p className="mt-6 text-base leading-relaxed text-zinc-600 dark:text-zinc-400 md:text-lg">
              Every great gathering, and every journey, is an <em className="not-italic font-semibold text-zinc-900 dark:text-zinc-100">asiko</em>:
              a window of time that brings people, culture and energy together. ASIKKO is the platform that makes that
              possible, at scale, across Africa. It started with events and now sells every kind of ticket: concerts and
              conferences, daily transport routes, your own website and the check-in at the door. One operating system for the
              continent&apos;s tickets.
            </p>
          </Reveal>

          {/* Brand pillars */}
          <Reveal as="section">
            <div className="mb-10 text-center">
              <h3 className="font-heading text-3xl font-extrabold tracking-tight">What we stand for</h3>
              <p className="mt-1.5 text-sm font-bold uppercase tracking-widest text-zinc-400">Six pillars, one world</p>
            </div>
            <div className="grid grid-cols-1 gap-4 stagger sm:grid-cols-2 lg:grid-cols-3">
              {PILLARS.map((p) => (
                <div
                  key={p.name}
                  className="press rounded-2xl border border-[#FF3D1F] bg-white p-6 dark:border-white/10 dark:bg-zinc-900"
                >
                  <div className="text-3xl">{p.emoji}</div>
                  <h4 className="mt-4 font-heading text-lg font-extrabold text-zinc-900 dark:text-zinc-100">{p.name}</h4>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">{p.desc}</p>
                </div>
              ))}
            </div>
          </Reveal>

          {/* Meet KKo */}
          <Reveal as="section">
            <div className="grid grid-cols-1 items-center gap-10 rounded-3xl border border-[#FF3D1F] bg-white p-8 dark:border-white/10 dark:bg-zinc-900 md:grid-cols-5 md:p-12">
              <div className="flex justify-center md:col-span-2">
                <div className="grid h-40 w-40 place-items-center rounded-3xl bg-[#0D0D0D] shadow-xl">
                  <img src="/favicon.svg" alt="KKo, the ASIKKO panda" className="h-32 w-32" />
                </div>
              </div>
              <div className="md:col-span-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">The mascot</h3>
                <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight">Meet KKo.</h2>
                <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 md:text-base">
                  Our panda isn&apos;t cute for cute&apos;s sake. KKo — named from the double-KK — is calm, confident and
                  always in the right place at the right time. KKo&apos;s eyes burn flame-red: a panda who&apos;s seen a
                  thousand incredible events and journeys and is ready to run the next one.
                </p>
              </div>
            </div>
          </Reveal>

          {/* Voice */}
          <Reveal as="section" className="rounded-3xl bg-[#0D0D0D] p-8 md:p-12">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">Our voice</h3>
            <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-[#F5F0E8]">In four words.</h2>
            <div className="mt-8 grid grid-cols-2 gap-4 stagger lg:grid-cols-4">
              {VOICE.map((v) => (
                <div key={v.word} className="rounded-2xl bg-white/[0.04] p-5 text-center min-w-0">
                  <div className={`font-heading text-base sm:text-lg lg:text-xl font-extrabold whitespace-nowrap ${v.color}`}>{v.word}</div>
                  <div className="mt-1 text-[11px] text-[#F5F0E8]/40">{v.note}</div>
                </div>
              ))}
            </div>
          </Reveal>

          {/* CTA */}
          <Reveal as="section" className="rounded-3xl bg-[#FF3D1F] p-8 text-center text-white md:p-12">
            <h2 className="font-heading text-3xl font-extrabold">Ready to sell your next ticket?</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/80">
              Join the organizers and operators using ASIKKO to fill rooms, stadiums and every seat on the timetable.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-4">
              <Link
                href="/signup"
                className="press rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#0D0D0D] transition-colors hover:bg-zinc-100"
              >
                Start selling
              </Link>
              <Link
                href="/events"
                className="press flex items-center gap-1.5 rounded-xl border border-white/30 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10"
              >
                Browse listings <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </Reveal>
        </div>
      </main>

      <Footer theme="light" />
    </div>
  );
}
