import {
  ArrowRight,
  ArrowDown,
  Check,
  Users,
  UserPlus,
  Split,
  Send,
  Wallet,
  Ticket,
  Clock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Reveal from "@/components/ui/Reveal";
import Faq from "../Faq";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Asikko Group Orders — Go as a Group. Split the Cost.",
  description:
    "Buy tickets for your whole crew in one order. Every friend pays their own share through a secure link — and each ticket lands in its owner's inbox when everyone's in.",
  openGraph: {
    title: "Asikko Group Orders — Go as a Group. Split the Cost.",
    description:
      "Buy tickets for your whole crew in one order. Each person pays their own share, and everyone gets their ticket when the group completes.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "Asikko Group Orders" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "Asikko Group Orders — Go as a Group. Split the Cost.",
    description: "One order, your whole crew. Everyone pays their share with Asikko Group Orders.",
    images: ["/logo-header.png"],
  },
};

const STEPS = [
  { icon: Users, title: "Start a group order", desc: "Choose “Buy as a group” on any eligible paid event instead of a single ticket." },
  { icon: UserPlus, title: "Add your crew", desc: "Pick the number of tickets (2–20, up to the organizer's limit) and add each member's email and name." },
  { icon: Split, title: "Choose your split", desc: "Split the total evenly, or set each person's share yourself with custom amounts." },
  { icon: Send, title: "Invites go out", desc: "Every member gets an email with the group page and their exact share." },
  { icon: Wallet, title: "Everyone pays their share", desc: "Each person pays only their portion through their own secure payment link." },
  { icon: Ticket, title: "Tickets land when everyone's in", desc: "The moment the whole group has paid, every member's QR ticket is issued and emailed to them." },
];

const BENEFITS = [
  { icon: Wallet, title: "Pay only your share.", desc: "No one fronts the whole bill — each member pays just their portion." },
  { icon: Users, title: "Invites handled for you.", desc: "Emails go out automatically with each person's share and their own link." },
  { icon: Split, title: "Equal or custom splits.", desc: "Split evenly, or set a custom amount per person." },
  { icon: ShieldCheck, title: "Secure payments.", desc: "Every share is processed safely through Asikko checkout." },
  { icon: Clock, title: "24 hours to complete.", desc: "Members have a day to pay, with live progress on the group page." },
  { icon: Ticket, title: "Tickets to every inbox.", desc: "QR tickets are issued to each member when the group completes." },
];

const FAQS = [
  {
    q: "Who can start a group order?",
    a: "Any signed-in user on an eligible paid event. The event page shows the “Buy as a group” option whenever group orders are available.",
  },
  {
    q: "How many people can join?",
    a: "Between 2 and 20 tickets per group, depending on the organizer's maximum for that event.",
  },
  {
    q: "Do I have to pay for everyone?",
    a: "No. Each member pays their own share through their own secure payment link. You only ever pay your portion.",
  },
  {
    q: "Can I split the cost unevenly?",
    a: "Yes. Choose a custom split and enter each person's amount, as long as the shares add up to the group total.",
  },
  {
    q: "When do tickets arrive?",
    a: "When every member has paid, each person's QR ticket is issued and emailed to them automatically.",
  },
  {
    q: "What if someone doesn't pay in time?",
    a: "Groups last 24 hours. If the group expires before everyone pays, nothing is charged and you can start a new group whenever you're ready.",
  },
  {
    q: "Does the whole group have to be paid?",
    a: "Yes — tickets are only issued once every share is settled, so nobody is left holding a half-paid seat.",
  },
];

export default async function GroupOrdersPage() {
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
                <Users className="h-3.5 w-3.5" /> Group Orders
              </span>
              <h1 className="mt-6 font-heading text-4xl font-extrabold leading-[1.05] tracking-tight text-[#F5F0E8] md:text-6xl">
                One order.{" "}
                <span className="text-[#FF3D1F]">
                  Your whole crew.
                </span>
              </h1>
              <p className="mx-auto mt-6 max-w-md text-base leading-relaxed text-[#F5F0E8]/70 md:mx-0 md:text-lg">
                Buy tickets together in a single order — and let everyone pay their own way.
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
                <Users className="h-24 w-24 text-[#FF3D1F]" />
                <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#FF3D1F] px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-white shadow-lg">
                  Go as a group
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
                How Group Orders work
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
                Better together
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
                &laquo;Don&apos;t let a single checkout stop the whole squad. Start a group order and go
                together.&raquo;
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/events"
                  className="press inline-flex items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20 transition-transform hover:scale-[1.02]"
                >
                  Find an event to group up for <ArrowRight className="h-4 w-4" />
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