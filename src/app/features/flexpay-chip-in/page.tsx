import {
  ArrowRight,
  ArrowDown,
  Users,
  Share2,
  Wallet,
  Gift,
  ShieldCheck,
  Sparkles,
  Ticket,
} from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Reveal from "@/components/ui/Reveal";
import Faq from "../Faq";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Asikko FlexPay Chip-In — Let Someone Pay Toward Your Ticket.",
  description:
    "Split your FlexPay installments with a little help. Get a chip-in link and let family or friends contribute to your ticket balance — they don't even need an Asikko account.",
  openGraph: {
    title: "Asikko FlexPay Chip-In — Let Someone Pay Toward Your Ticket.",
    description:
      "Get a chip-in link and let family or friends contribute to your FlexPay balance. No account needed for contributors.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "Asikko FlexPay Chip-In" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "Asikko FlexPay Chip-In — Let Someone Pay Toward Your Ticket.",
    description: "Let family and friends help pay your way with Asikko FlexPay Chip-In.",
    images: ["/logo-header.png"],
  },
};

const STEPS = [
  { icon: Users, title: "Open your FlexPay plan", desc: "Find your plan in the FlexPay section of your dashboard." },
  { icon: Share2, title: "Get your chip-in link", desc: "One tap creates a private share link for your plan." },
  { icon: Gift, title: "Share it with anyone", desc: "Send it to family, friends, or even a sponsor — group effort, covered." },
  { icon: Wallet, title: "They chip in any amount", desc: "The link opens a secure checkout where they pay whatever they like." },
  { icon: Ticket, title: "It goes straight to your balance", desc: "Every contribution lands on your plan and brings your ticket closer." },
];

const BENEFITS = [
  { icon: Gift, title: "No account needed.", desc: "Contributors don't need an Asikko account — just the link." },
  { icon: Wallet, title: "Any amount, anytime.", desc: "Friends can chip in whatever fits, as many times as they like." },
  { icon: Users, title: "Great for group efforts.", desc: "Birthday gift, sponsorship, or a group covering one member — the link does it all." },
  { icon: ShieldCheck, title: "Secure checkout.", desc: "Every contribution is processed safely through Asikko checkout." },
  { icon: Ticket, title: "Closer to your ticket.", desc: "Contributions count toward your balance; your QR ticket still arrives at 100%." },
  { icon: Share2, title: "Share it anywhere.", desc: "WhatsApp, Instagram, email — one link, wherever your people are." },
];

const FAQS = [
  {
    q: "What is a FlexPay Chip-In?",
    a: "A private link you can generate from your FlexPay plan. Anyone who opens it can contribute money toward your plan's balance, helping you pay for your ticket faster.",
  },
  {
    q: "Does the person contributing need an Asikko account?",
    a: "No. They just open the link and pay through the secure checkout — no sign-up required.",
  },
  {
    q: "Can anyone with the link chip in?",
    a: "Yes. Anyone you share the link with can contribute toward that plan. Share it only with people you trust.",
  },
  {
    q: "What do contributors see?",
    a: "They see the event and the amount they're contributing. They don't see your full payment history or your other plans.",
  },
  {
    q: "When do I get my ticket?",
    a: "As usual — the moment your plan balance hits 100%, your QR ticket is issued automatically.",
  },
  {
    q: "Can I switch my chip-in link off?",
    a: "Yes. You can switch it on or off from your FlexPay dashboard at any time.",
  },
];

export default async function FlexPayChipInPage() {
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
                <Share2 className="h-3.5 w-3.5" /> FlexPay Chip-In
              </span>
              <h1 className="mt-6 font-heading text-4xl font-extrabold leading-[1.05] tracking-tight text-[#F5F0E8] md:text-6xl">
                Pay your way —{" "}
                <span className="text-[#FF3D1F]">
                  with a little help.
                </span>
              </h1>
              <p className="mx-auto mt-6 max-w-md text-base leading-relaxed text-[#F5F0E8]/70 md:mx-0 md:text-lg">
                Share your FlexPay with family or friends. They chip in any amount, straight to your
                balance — no account needed.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-4 md:justify-start">
                <Link
                  href="/flexpay"
                  className="press inline-flex items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20 transition-transform hover:scale-[1.02]"
                >
                  About FlexPay <ArrowRight className="h-4 w-4" />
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
                <Share2 className="h-24 w-24 text-[#FF3D1F]" />
                <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#FF3D1F] px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-white shadow-lg">
                  Anyone can chip in
                </span>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-5xl space-y-24 px-6 py-24">
          {/* 2. HOW IT WORKS */}
          <Reveal as="section" className="scroll-mt-28">
            <div id="how-it-works" className="mb-12 text-center">
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">Step by step</h2>
              <h3 className="mt-2 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">
                How FlexPay Chip-In works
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
                The kindness of friends, on your ticket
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

          {/* 4. FAQ */}
          <Reveal as="section">
            <div className="mb-10 text-center">
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">Good to know</h2>
              <h3 className="mt-2 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">
                Frequently asked questions
              </h3>
            </div>
            <Faq items={FAQS} />
          </Reveal>
        </div>

        {/* 5. FINAL CTA BAND */}
        <section className="px-6 pb-24">
          <Reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-[#0D0D0D] p-8 text-center md:p-14">
            <div className="absolute left-1/2 top-0 -z-0 h-72 w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF3D1F]/20 blur-[110px]" />
            <div className="relative z-10">
              <Sparkles className="mx-auto mb-5 h-8 w-8 text-[#FF3D1F]" />
              <p className="mx-auto max-w-2xl font-heading text-2xl font-extrabold leading-snug text-[#F5F0E8] md:text-3xl">
                &laquo;Your people want to help — give them a link and let them. Your ticket, funded
                together.&raquo;
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/flexpay"
                  className="press inline-flex items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20 transition-transform hover:scale-[1.02]"
                >
                  Learn about FlexPay <ArrowRight className="h-4 w-4" />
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