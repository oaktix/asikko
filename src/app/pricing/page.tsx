import { HiCheckCircle } from "react-icons/hi2";
import Link from "next/link";
import { resolvePlatformFeePercent, type PlatformMarkupConfig } from "@/lib/fees";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import type { Metadata } from 'next';

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "Pricing – ASIKKO",
  description: "Transparent pricing for event and transport organizers.",
  openGraph: {
    title: "Pricing – ASIKKO",
    description: "Transparent pricing for event and transport organizers.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL
  },
  twitter: {
    card: "summary_large_image",
    title: "Pricing – ASIKKO",
    description: "Transparent pricing for event and transport organizers.",
    images: ["/logo-header.png"]
  }
});

export default async function PricingPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: markup } = await supabase.from("system_configurations").select("value").eq("key", "platform_markup").maybeSingle();
  const percent = resolvePlatformFeePercent(null, markup?.value as PlatformMarkupConfig | null);

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Header */}
      <Navbar user={user} theme="light" />

      {/* Content */}
      <main className="flex-1 max-w-5xl mx-auto w-full pt-32 pb-24 px-6 relative">
        <div data-reveal="scale" className="text-center mb-16 space-y-3 animate-fade-up">
          <h1 className="text-4xl md:text-5xl font-extrabold font-heading text-[#FF3D1F] tracking-tight">Simple, transparent fees</h1>
          <p className="text-zinc-500 text-sm max-w-md mx-auto font-medium">No setup fees and no monthly costs to sell tickets for events or transport routes. Websites are an optional extra.</p>
        </div>

        <div data-reveal className="stagger grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
          {/* Free */}
          <div className="apple-card-glow p-8 flex flex-col justify-between">
            <div>
              <span className="text-[11px] uppercase font-bold text-zinc-400 tracking-wider">For free tickets</span>
              <h3 className="text-2xl font-bold font-heading text-zinc-800 dark:text-zinc-100 mt-2">Free</h3>
              <div className="mt-4 mb-6">
                <span className="text-4xl font-extrabold text-[#FF3D1F]">₦0</span>
                <span className="text-xs text-zinc-400 font-semibold uppercase ml-1">/ ticket</span>
              </div>
              <hr className="border-t border-black/[0.06] dark:border-white/[0.08] my-4" />
              <ul className="space-y-3.5 text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Free tickets only</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Unlimited tickets</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Instant QR delivery</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Basic analytics</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Check-in app</li>
              </ul>
            </div>

            <Link
              href="/signup"
              className="press mt-8 w-full py-3.5 rounded-full border border-[#FF3D1F]/30 text-[#FF3D1F] text-center font-semibold text-sm hover:bg-[#FF3D1F]/5 transition-colors"
            >
              Start for free
            </Link>
          </div>

          {/* Standard */}
          <div className="apple-card-glow p-8 border-2 border-[#FF3D1F] relative flex flex-col justify-between shadow-xl shadow-[#FF3D1F]/10">
            <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#FF3D1F] text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full shadow-md">
              Most Popular
            </span>
            <div>
              <span className="text-[11px] uppercase font-bold text-[#FF3D1F] tracking-wider">For events and routes</span>
              <h3 className="text-2xl font-bold font-heading text-zinc-800 dark:text-zinc-100 mt-2">Standard</h3>
              <div className="mt-4 mb-6">
                <span className="text-4xl font-extrabold text-[#FF3D1F]">{percent}%</span>
                <span className="text-xs text-zinc-400 font-semibold uppercase ml-1">/ ticket sold</span>
              </div>
              <hr className="border-t border-black/[0.06] dark:border-white/[0.08] my-4" />
              <ul className="space-y-3.5 text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Plus payment processing: 1.5%, at most ₦2,000 per payment</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Buyers pay the fees, or you can cover them</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Bank transfer and OPay payments</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Money in your bank within 24 hours of your request, once your event ends</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Advanced sales analytics</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Organizer app & scanner</li>
              </ul>
            </div>

            <Link
              href="/signup"
              className="press mt-8 w-full py-3.5 rounded-full bg-[#FF3D1F] hover:bg-[#FF3D1F]/90 text-white text-center font-semibold text-sm transition-all shadow-lg shadow-[#FF3D1F]/20"
            >
              Start selling
            </Link>
          </div>

          {/* Enterprise */}
          <div className="apple-card-glow p-8 flex flex-col justify-between">
            <div>
              <span className="text-[11px] uppercase font-bold text-zinc-400 tracking-wider">For high-volume ticket sellers</span>
              <h3 className="text-2xl font-bold font-heading text-zinc-800 dark:text-zinc-100 mt-2">Enterprise</h3>
              <div className="mt-4 mb-6">
                <span className="text-4xl font-extrabold text-[#FF3D1F]">Custom</span>
              </div>
              <hr className="border-t border-black/[0.06] dark:border-white/[0.08] my-4" />
              <ul className="space-y-3.5 text-xs text-zinc-600 dark:text-zinc-400 font-medium">
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Lower commission rates</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Dedicated account support</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Custom white-label branding</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> Advanced API & webhook access</li>
                <li className="flex items-center gap-2"><HiCheckCircle className="w-4 h-4 text-[#3D6B4A]" /> On-site check-in support</li>
              </ul>
            </div>

            <Link
              href="/contact"
              className="press mt-8 w-full py-3.5 rounded-full border border-[#FF3D1F]/30 text-[#FF3D1F] text-center font-semibold text-sm hover:bg-[#FF3D1F]/5 transition-colors"
            >
              Contact sales
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer theme="light" />
    </div>
  );
}
