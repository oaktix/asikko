/* eslint-disable @next/next/no-img-element */
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Reveal from "@/components/ui/Reveal";
import type { Metadata } from "next";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "About ASIKKO — Africa's Event Operating System",
  description:
    "From Yoruba, asiko means 'the right time.' ASIKKO is the operating system for Africa's events — discovery, ticketing, commerce and marketplace in one.",
  openGraph: {
    title: "About ASIKKO — Africa's Event Operating System",
    description: "The right time for every event. Built from Ibadan for the continent.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "About ASIKKO — Africa's Event Operating System",
    description: "The right time for every event. Built from Ibadan for the continent.",
    images: ["/logo-header.png"],
  },
});

const PILLARS = [
  { emoji: "⏱", name: "Timely", desc: "Every feature exists to help events happen at the right time, with the right people, flawlessly." },
  { emoji: "🌍", name: "African-born", desc: "Built from Ibadan for the continent. Our roots are our superpower, not a limitation." },
  { emoji: "🐼", name: "Community", desc: "Pandas are social, memorable and beloved everywhere. So is ASIKKO — the platform your city can't stop talking about." },
  { emoji: "⚡", name: "Electric", desc: "We power the charged energy between a crowd and a stage, a vendor and a brief, a professional and an opportunity." },
  { emoji: "🏗", name: "Infrastructure", desc: "Not just a ticketing app. The operating system — discovery, management, commerce, CRM and marketplace, all in one." },
  { emoji: "🎯", name: "Precision", desc: "Sharp tools for professionals. Smooth flows for attendees. No friction between a great idea and a great event." },
];

const VOICE = [
  { word: "Electric", color: "text-indigo-500", note: "High energy, charged" },
  { word: "Warm", color: "text-amber-500", note: "Community, belonging" },
  { word: "Sharp", color: "text-emerald-500", note: "Precise, no filler" },
  { word: "Grounded", color: "text-[#FFFFFF]", note: "African roots, global vision" },
];

export default async function AboutPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div className="flex flex-col min-h-screen bg-[#FFFFFF] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      <Navbar user={user} theme="light" />

      <main className="flex-1 w-full">
        {/* Hero */}
        <section className="relative overflow-hidden bg-[#0D0D0D] px-6 pt-36 pb-24 text-center">
          <div className="absolute left-1/2 top-1/3 -z-0 h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/15 blur-[120px]" />
          <div className="relative z-10 mx-auto max-w-3xl stagger">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-400">
              Africa&apos;s Event Operating System
            </span>
            <h1 className="mt-6 font-heading text-4xl font-extrabold leading-[1.05] tracking-tight text-[#FFFFFF] md:text-6xl">
              The right time for <span className="text-indigo-500">every event.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#FFFFFF]/70 md:text-lg">
              From Yoruba, <em className="not-italic font-semibold text-[#FFFFFF]">asiko</em> means{" "}
              <em className="not-italic font-semibold text-indigo-400">&quot;the right time.&quot;</em> We doubled the K
              because we double the moment.
            </p>
          </div>
        </section>

        <div className="mx-auto w-full max-w-5xl space-y-24 px-6 py-24">
          {/* Origin story */}
          <Reveal as="section" className="mx-auto max-w-3xl text-center">
            <h2 className="text-xs font-bold uppercase tracking-widest text-indigo-500">Origin</h2>
            <h3 className="mt-2 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">Why ASIKKO.</h3>
            <p className="mt-6 text-base leading-relaxed text-zinc-600 dark:text-zinc-400 md:text-lg">
              Every great event is an <em className="not-italic font-semibold text-zinc-900 dark:text-zinc-100">asiko</em> —
              a window of time that brings people, culture and energy together. ASIKKO is the platform that makes that
              possible, at scale, across Africa and beyond. Not just a ticketing app — the operating system for the
              continent&apos;s events: discovery, management, commerce, CRM and marketplace, all in one.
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
                  className="press rounded-2xl border border-[#80B0EC] bg-white p-6 dark:border-white/10 dark:bg-zinc-900"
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
            <div className="grid grid-cols-1 items-center gap-10 rounded-3xl border border-[#80B0EC] bg-white p-8 dark:border-white/10 dark:bg-zinc-900 md:grid-cols-5 md:p-12">
              <div className="flex justify-center md:col-span-2">
                <div className="grid h-40 w-40 place-items-center rounded-3xl bg-[#0D0D0D] shadow-xl">
                  <img src="/favicon.svg" alt="KKo, the ASIKKO panda" className="h-32 w-32" />
                </div>
              </div>
              <div className="md:col-span-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-indigo-500">The mascot</h3>
                <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight">Meet KKo.</h2>
                <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 md:text-base">
                  Our panda isn&apos;t cute for cute&apos;s sake. KKo — named from the double-KK — is calm, confident and
                  always in the right place at the right time. KKo&apos;s eyes burn flame-red: a panda who&apos;s seen a
                  thousand incredible events and is ready to run the next one.
                </p>
              </div>
            </div>
          </Reveal>

          {/* Voice */}
          <Reveal as="section" className="rounded-3xl bg-[#0D0D0D] p-8 md:p-12">
            <h3 className="text-xs font-bold uppercase tracking-widest text-indigo-500">Our voice</h3>
            <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-[#FFFFFF]">In four words.</h2>
            <div className="mt-8 grid grid-cols-2 gap-4 stagger lg:grid-cols-4">
              {VOICE.map((v) => (
                <div key={v.word} className="rounded-2xl bg-white/[0.04] p-5 text-center min-w-0">
                  <div className={`font-heading text-base sm:text-lg lg:text-xl font-extrabold whitespace-nowrap ${v.color}`}>{v.word}</div>
                  <div className="mt-1 text-[11px] text-[#FFFFFF]/40">{v.note}</div>
                </div>
              ))}
            </div>
          </Reveal>

          {/* CTA */}
          <Reveal as="section" className="rounded-3xl bg-indigo-500 p-8 text-center text-white md:p-12">
            <h2 className="font-heading text-3xl font-extrabold">Ready to host your next event?</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/80">
              Join the organisers using ASIKKO to fill rooms, stadiums and everything in between.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-4">
              <Link
                href="/signup"
                className="press rounded-xl bg-white px-6 py-3 text-sm font-bold text-indigo-900 transition-colors hover:bg-zinc-100"
              >
                List your event
              </Link>
              <Link
                href="/events"
                className="press flex items-center gap-1.5 rounded-xl border border-white/30 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10"
              >
                Browse events <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </Reveal>
        </div>
      </main>

      <Footer theme="light" />
    </div>
  );
}
