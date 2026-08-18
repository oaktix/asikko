import {
  ArrowRight,
  ArrowDown,
  Ticket,
  Send,
  MailCheck,
  CheckCircle2,
  ShieldCheck,
  Clock,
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
  title: "Asikko Ticket Transfers — Plans Changed? Pass It On.",
  description:
    "Can't make it anymore? Hand your ticket to a friend in two taps. They accept in one click and the ticket — QR code and all — is theirs.",
  openGraph: {
    title: "Asikko Ticket Transfers — Plans Changed? Pass It On.",
    description:
      "Hand your ticket to a friend in two taps. They accept in one click and the ticket — QR code and all — is theirs.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "Asikko Ticket Transfers" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "Asikko Ticket Transfers — Plans Changed? Pass It On.",
    description: "Pass your ticket to a friend with Asikko Ticket Transfers.",
    images: ["/logo-header.png"],
  },
};

const STEPS = [
  { icon: Ticket, title: "Open your ticket in My Tickets", desc: "Find the ticket you want to hand over." },
  { icon: Send, title: "Choose “Transfer ticket”", desc: "Enter your recipient's name and email." },
  { icon: MailCheck, title: "They get a secure invite", desc: "The recipient receives an email with a unique accept link." },
  { icon: CheckCircle2, title: "They accept", desc: "The moment they accept, ownership — and the QR code — moves to them." },
];

const BENEFITS = [
  { icon: ShieldCheck, title: "Secure by design.", desc: "Only the current ticket holder can start a transfer, and nothing changes until the recipient accepts." },
  { icon: Send, title: "Two-tap handover.", desc: "Transfer from anywhere — no calls, no meeting up." },
  { icon: Ticket, title: "QR travels with the ticket.", desc: "The new holder's ticket and QR are ready instantly after acceptance." },
  { icon: MailCheck, title: "Clear invites.", desc: "Recipients get a friendly email with the event details and their own accept link." },
  { icon: Clock, title: "No pressure.", desc: "Transfers stay pending until accepted, declined, or cancelled by the sender." },
  { icon: Sparkles, title: "Works for anyone.", desc: "Recipients don't need an existing account — one can be created for them when they accept." },
];

const FAQS = [
  {
    q: "Who can transfer a ticket?",
    a: "Only the ticket holder — the person whose name is on the ticket. A purchaser can't transfer a ticket unless they're also the holder.",
  },
  {
    q: "What does the recipient need to do?",
    a: "Tap the link in their email and accept. If they don't have an Asikko account yet, one is created for them as part of accepting.",
  },
  {
    q: "When does ownership actually change?",
    a: "Only when the recipient accepts. Until then, nothing changes and the ticket stays with you.",
  },
  {
    q: "Can I change my mind?",
    a: "Yes. The sender can cancel a pending transfer, and the recipient can decline it.",
  },
  {
    q: "What if I get a transfer invite I didn't expect?",
    a: "You can safely ignore it — nothing changes unless you accept. You can also decline the transfer.",
  },
  {
    q: "Does the recipient see payment details?",
    a: "No. Transfer emails and pages never show prices or payment information — only event and ticket details.",
  },
  {
    q: "Is my QR code still valid after I transfer?",
    a: "No. When the transfer completes, your old ticket is cancelled and the new holder receives a fresh ticket and QR code for check-in.",
  },
  {
    q: "Is there a record of the transfer?",
    a: "Yes. Every transfer is recorded with the sender, recipient, and timestamps, which helps us keep ownership clear and secure.",
  },
];

export default async function TicketTransfersPage() {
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
                <Send className="h-3.5 w-3.5" /> Ticket Transfers
              </span>
              <h1 className="mt-6 font-heading text-4xl font-extrabold leading-[1.05] tracking-tight text-[#F5F0E8] md:text-6xl">
                Plans changed?{" "}
                <span className="text-[#FF3D1F]">
                  Pass it on.
                </span>
              </h1>
              <p className="mx-auto mt-6 max-w-md text-base leading-relaxed text-[#F5F0E8]/70 md:mx-0 md:text-lg">
                Hand your ticket to a friend in two taps. They accept in one click — and the ticket,
                QR code and all, is theirs.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-4 md:justify-start">
                <Link
                  href="/dashboard/tickets"
                  className="press inline-flex items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20 transition-transform hover:scale-[1.02]"
                >
                  Go to My Tickets <ArrowRight className="h-4 w-4" />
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
                <Ticket className="h-24 w-24 text-[#FF3D1F]" />
                <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#FF3D1F] px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-white shadow-lg">
                  Two taps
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
                How Ticket Transfers work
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
                Never let a ticket go to waste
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
              <Ticket className="mx-auto mb-5 h-8 w-8 text-[#FF3D1F]" />
              <p className="mx-auto max-w-2xl font-heading text-2xl font-extrabold leading-snug text-[#F5F0E8] md:text-3xl">
                &laquo;Something came up? Somebody else&apos;s plans changed? Keep the night alive — pass the
                ticket on.&raquo;
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/dashboard/tickets"
                  className="press inline-flex items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20 transition-transform hover:scale-[1.02]"
                >
                  View My Tickets <ArrowRight className="h-4 w-4" />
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