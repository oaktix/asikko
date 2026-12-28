import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight, type LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Reveal from "@/components/ui/Reveal";
import Faq from "./Faq";

interface Point { icon: LucideIcon; title: string; desc: string }
export interface FeatureContent {
  name: string;
  icon: LucideIcon;
  headline: string;
  highlight: string;
  intro: string;
  badge: string;
  cta: { href: string; label: string };
  steps: Point[];
  benefitsTitle: string;
  benefits: Point[];
  faqs: { q: string; a: string }[];
  closing: string;
}

export function featureMetadata(title: string, description: string): Metadata {
  return {
    title,
    description,
    openGraph: { title, description, type: "website", images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: ["/logo-header.png"] },
  };
}

const ctaClass =
  "press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20";

function SectionTitle({ label, title }: { label: string; title: string }) {
  return (
    <div className="mb-10 text-center">
      <h2 className="text-xs font-bold uppercase tracking-widest text-[#FF3D1F]">{label}</h2>
      <h3 className="mt-2 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">{title}</h3>
    </div>
  );
}

/** Shared layout for feature explainers, matching Group Orders and Ticket Transfers. */
export default async function FeaturePage({ content: c, children }: { content: FeatureContent; children?: ReactNode }) {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const Icon = c.icon;
  return (
    <div className="flex min-h-screen flex-col overflow-hidden bg-[#F5F0E8] text-zinc-900 dark:bg-[#0D0D0D] dark:text-zinc-100">
      <Navbar user={user} theme="light" />
      <main className="w-full flex-1">
        <section className="relative overflow-hidden bg-[#0D0D0D] px-6 pb-24 pt-36">
          <div className="absolute left-1/2 top-1/3 h-[420px] w-[620px] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF3D1F]/15 blur-[120px]" />
          <div className="relative z-10 mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-2">
            <div className="stagger text-center md:text-left">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF3D1F]/30 bg-[#FF3D1F]/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-[#FF3D1F]">
                <Icon className="h-3.5 w-3.5" aria-hidden /> {c.name}
              </span>
              <h1 className="mt-6 font-heading text-4xl font-extrabold leading-[1.05] tracking-tight text-[#F5F0E8] md:text-6xl">
                {c.headline} <span className="text-[#FF3D1F]">{c.highlight}</span>
              </h1>
              <p className="mx-auto mt-6 max-w-md text-base leading-relaxed text-[#F5F0E8]/70 md:mx-0 md:text-lg">{c.intro}</p>
              <div className="mt-8 flex flex-wrap justify-center gap-4 md:justify-start">
                <Link href={c.cta.href} className={ctaClass}>
                  {c.cta.label} <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <a href="#how-it-works" className="press inline-flex min-h-11 items-center rounded-xl border border-white/20 px-6 py-3 text-sm font-bold text-[#F5F0E8] hover:bg-white/10">
                  How it works
                </a>
              </div>
            </div>
            <div className="flex justify-center md:justify-end">
              <div className="relative grid h-52 w-52 place-items-center rounded-[2rem] bg-white/[0.04] ring-1 ring-white/10 md:h-64 md:w-64">
                <Icon className="h-24 w-24 text-[#FF3D1F]" aria-hidden />
                <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#FF3D1F] px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-white">
                  {c.badge}
                </span>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-5xl space-y-24 px-6 py-24">
          <Reveal as="section" className="scroll-mt-28">
            <div id="how-it-works" className="scroll-mt-28">
              <SectionTitle label="Step by step" title={`How ${c.name} work${/s$/.test(c.name) ? "" : "s"}`} />
            </div>
            <ol className="mx-auto flex max-w-xl flex-col">
              {c.steps.map((s, i) => (
                <li key={s.title} className="flex flex-col items-center">
                  <div className="flex w-full items-start gap-4 rounded-2xl border border-[#FF3D1F] bg-white p-5 dark:border-white/10 dark:bg-zinc-900">
                    <div className="relative grid h-11 w-11 flex-none place-items-center rounded-xl bg-[#FF3D1F] text-white">
                      <s.icon className="h-5 w-5" aria-hidden />
                      <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-[#0D0D0D] text-[11px] font-bold text-[#F5F0E8] ring-2 ring-[#F5F0E8] dark:ring-zinc-900">
                        {i + 1}
                      </span>
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <h4 className="font-heading text-base font-extrabold">{s.title}</h4>
                      <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{s.desc}</p>
                    </div>
                  </div>
                  {i < c.steps.length - 1 && <ArrowDown className="my-2 h-5 w-5 text-[#A89F8F]" aria-hidden />}
                </li>
              ))}
            </ol>
          </Reveal>

          {children}

          <Reveal as="section">
            <SectionTitle label="Why you'll love it" title={c.benefitsTitle} />
            <div className="stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {c.benefits.map((b) => (
                <div key={b.title} className="rounded-2xl border border-[#FF3D1F] bg-white p-6 dark:border-white/10 dark:bg-zinc-900">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#FF3D1F]/10 text-[#FF3D1F]">
                    <b.icon className="h-5 w-5" aria-hidden />
                  </div>
                  <h4 className="mt-4 font-heading text-base font-extrabold">{b.title}</h4>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{b.desc}</p>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal as="section">
            <SectionTitle label="Good to know" title="Frequently asked questions" />
            <Faq items={c.faqs} />
          </Reveal>
        </div>

        <section className="px-6 pb-24">
          <div className="mx-auto max-w-5xl rounded-3xl bg-[#0D0D0D] p-8 text-center md:p-14">
            <p className="mx-auto max-w-2xl font-heading text-2xl font-extrabold leading-snug text-[#F5F0E8] md:text-3xl">{c.closing}</p>
            <Link href={c.cta.href} className={`${ctaClass} mt-8`}>
              {c.cta.label} <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </section>
      </main>
      <Footer theme="light" />
    </div>
  );
}
