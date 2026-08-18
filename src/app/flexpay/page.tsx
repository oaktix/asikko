/* eslint-disable @next/next/no-img-element */
import {
  ArrowRight,
  ArrowDown,
  Check,
  ShoppingCart,
  Wallet,
  CalendarClock,
  Ticket,
  ShieldCheck,
  Clock,
  CircleDollarSign,
  Sparkles,
  ToggleRight,
  Share2,
} from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Reveal from "@/components/ui/Reveal";
import FaqAccordion from "./FaqAccordion";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Asikko FlexPay — Reserve Now. Pay Your Way.",
  description:
    "Attend the events you love without paying everything at once. Reserve your ticket with as little as 30%, then pay at your own pace before the event starts.",
  openGraph: {
    title: "Asikko FlexPay — Reserve Now. Pay Your Way.",
    description:
      "Attend the events you love without paying everything at once. Reserve now, pay your way with Asikko FlexPay.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "Asikko FlexPay" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "Asikko FlexPay — Reserve Now. Pay Your Way.",
    description: "Reserve now, pay your way with Asikko FlexPay.",
    images: ["/logo-header.png"],
  },
};

const STEPS = [
  { icon: ShoppingCart, title: "Choose FlexPay at checkout", desc: "Pick FlexPay on any eligible paid event when you check out." },
  { icon: Wallet, title: "Pay at least 30%", desc: "Make a first payment of 30% or more to reserve your spot." },
  { icon: CircleDollarSign, title: "Pay any amount, anytime", desc: "Top up the balance in any amount, as often as you like." },
  { icon: CalendarClock, title: "Complete payment before the event starts", desc: "Finish paying before the official start time." },
  { icon: Ticket, title: "Receive your ticket instantly", desc: "Your QR ticket is issued the moment your balance hits 100%." },
];

const BENEFITS = [
  { icon: Sparkles, title: "Reserve tickets before they sell out.", desc: "Lock in your spot the moment you decide to go." },
  { icon: Wallet, title: "Pay at your own pace.", desc: "Split the cost into payments that suit your budget." },
  { icon: ShieldCheck, title: "Secure online payments.", desc: "Every payment is processed safely through Asikko checkout." },
  { icon: Check, title: "No hidden charges.", desc: "You only pay the ticket price and any clearly shown fees." },
  { icon: ToggleRight, title: "Works on eligible events.", desc: "Look for the FlexPay badge on participating events." },
];

export default async function FlexPayPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      <Navbar user={user} theme="light" />

      <main className="flex-1 w-full">
        {/* 1. HERO */}
        <section className="relative overflow-hidden bg-[#0D0D0D] px-6 pt-36 pb-24">
          <div className="absolute left-1/2 top-1/3 -z-0 h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF3D1F]/15 blur-[120px]" />
          <div className="relative z-10 mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-2">
            <div className="stagger text-center md:text-left">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF3D1F]/30 bg-[#FF3D1F]/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-[#FF3D1F]">
                <Sparkles className="h-3.5 w-3.5" /> FlexPay Available
              </span>
              <h1 className="mt-6 font-heading text-4xl font-extrabold leading-[1.05] tracking-tight text-[#F5F0E8] md:text-6xl">
                Reserve Now.{" "}
                <span className="text-[#FF3D1F]">
                  Pay Your Way.
                </span>
              </h1>
              <p className="mx-auto mt-6 max-w-md text-base leading-relaxed text-[#F5F0E8]/70 md:mx-0 md:text-lg">
                Attend the events you love without paying everything at once.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-4 md:justify-start">
                <Link
                  href="/events"
                  className="press inline-flex items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20 transition-transform hover:scale-[1.02]"
                >
                  Explore events <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="press inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-6 py-3 text-sm font-bold text-[#F5F0E8] transition-colors hover:bg-white/10"
                >
                  How it works
                </a>
              </div>
            </div>

            <div className="flex justify-center md:justify-end">
              <div className="relative grid h-52 w-52 place-items-center rounded-[2rem] bg-white/[0.04] ring-1 ring-white/10 md:h-64 md:w-64">
                <img
                  src="/kko-wave.gif"
                  alt="KKo the Asikko panda waving"
                  className="h-44 w-44 object-contain md:h-52 md:w-52"
                />
                <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#FF3D1F] px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-white shadow-lg">
                  FlexPay Available
                </span>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-5xl space-y-24 px-6 py-24">
          {/* 2. HOW FLEXPAY WORKS */}
          <Reveal as="section" className="scroll-mt-28">
            <div id="how-it-works" className="mb-12 text-center">
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">Step by step</h2>
              <h3 className="mt-2 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">
                How FlexPay works
              </h3>
            </div>

            <ol className="mx-auto flex max-w-xl flex-col items-stretch">
              {STEPS.map((step, i) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="flex flex-col items-center">
                    <div className="flex w-full items-start gap-4 rounded-2xl border border-[#FF3D1F] bg-white p-5 dark:border-white/10 dark:bg-zinc-900">
                      <div className="relative flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-[#FF3D1F] text-white shadow-md shadow-[#FF3D1F]/20">
                        <Icon className="h-5 w-5" />
                        <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-[#0D0D0D] text-[11px] font-bold text-[#F5F0E8] ring-2 ring-[#F5F0E8] dark:ring-zinc-900">
                          {i + 1}
                        </span>
                      </div>
                      <div className="min-w-0 pt-0.5">
                        <h4 className="font-heading text-base font-extrabold text-zinc-900 dark:text-zinc-100">
                          {step.title}
                        </h4>
                        <p className="mt-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {step.desc}
                        </p>
                      </div>
                    </div>
                    {i < STEPS.length - 1 && (
                      <ArrowDown className="my-2 h-5 w-5 text-[#A89F8F]" aria-hidden="true" />
                    )}
                  </li>
                );
              })}
            </ol>
          </Reveal>

          {/* 3. BENEFITS */}
          <Reveal as="section">
            <div className="mb-10 text-center">
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">Why you&apos;ll love it</h2>
              <h3 className="mt-2 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">
                The perks of paying flexibly
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-4 stagger sm:grid-cols-2 lg:grid-cols-3">
              {BENEFITS.map((b) => {
                const Icon = b.icon;
                return (
                  <div
                    key={b.title}
                    className="press rounded-2xl border border-[#FF3D1F] bg-white p-6 dark:border-white/10 dark:bg-zinc-900"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FF3D1F]/10 text-[#FF3D1F]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h4 className="mt-4 font-heading text-base font-extrabold leading-snug text-zinc-900 dark:text-zinc-100">
                      {b.title}
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">{b.desc}</p>
                  </div>
                );
              })}
            </div>
          </Reveal>

          {/* 4. FLEXPAY CHIP-IN */}
          <Reveal as="section">
            <div className="grid items-center gap-8 rounded-3xl border border-[#FF3D1F] bg-white p-8 md:grid-cols-[auto_1fr_auto] md:p-10 dark:border-white/10 dark:bg-zinc-900">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF3D1F]/10 text-[#FF3D1F]">
                <Share2 className="h-7 w-7" />
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">
                  FlexPay Chip-In
                </span>
                <h3 className="mt-2 font-heading text-2xl font-extrabold tracking-tight text-zinc-900 md:text-3xl dark:text-zinc-100">
                  Get a little help from your people.
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Share a link and let family or friends chip in toward your ticket — any amount, any
                  time, and they don&apos;t even need an Asikko account.
                </p>
              </div>
              <Link
                href="/features/flexpay-chip-in"
                className="press inline-flex items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20 transition-transform hover:scale-[1.02]"
              >
                Learn about Chip-In <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </Reveal>

          {/* 5. FAQ */}
          <Reveal as="section">
            <div className="mb-10 text-center">
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">Good to know</h2>
              <h3 className="mt-2 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">
                Frequently asked questions
              </h3>
            </div>
            <FaqAccordion />
          </Reveal>
        </div>

        {/* 5. FINAL CTA BAND */}
        <section className="px-6 pb-24">
          <Reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-[#0D0D0D] p-8 text-center md:p-14">
            <div className="absolute left-1/2 top-0 -z-0 h-72 w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF3D1F]/20 blur-[110px]" />
            <div className="relative z-10">
              <Clock className="mx-auto mb-5 h-8 w-8 text-[#FF3D1F]" />
              <p className="mx-auto max-w-2xl font-heading text-2xl font-extrabold leading-snug text-[#F5F0E8] md:text-3xl">
                &laquo;Don&apos;t miss out because of one payment. Reserve your spot today and pay at your own
                pace with Asikko FlexPay.&raquo;
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/events"
                  className="press inline-flex items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20 transition-transform hover:scale-[1.02]"
                >
                  Explore events <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/flexpay/terms"
                  className="press inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-6 py-3 text-sm font-bold text-[#F5F0E8] transition-colors hover:bg-white/10"
                >
                  Read the FlexPay Terms
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <Footer theme="light" />
    </div>
  );
}
