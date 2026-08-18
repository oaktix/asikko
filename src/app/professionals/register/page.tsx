import { redirect } from "next/navigation";
import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import ProfessionalRegistrationWizard from "@/components/professionals/ProfessionalRegistrationWizard";
import { createClient } from "@/lib/supabase/server";
import { getCategories } from "@/lib/professionals/queries";
import { getProfessionalsByUserId } from "@/lib/professionals/queries";
import Link from "next/link";
import { CheckCircle, ArrowRight, Layers } from "lucide-react";

export const metadata: Metadata = {
  title: "Register as an Event Professional | ASIKKO",
  description:
    "Create your free professional profile on ASIKKO and start receiving bookings from thousands of event organisers across Nigeria.",
};

export default async function RegisterProfessionalPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/professionals/register");
  }

  const [categories, existingProfiles] = await Promise.all([
    getCategories(),
    getProfessionalsByUserId(user.id),
  ]);

  // A single account may own multiple profiles, each in a different
  // category. We never hard-block here — if the user already has one or
  // more profiles, they can still register an additional one in a new
  // category. The backend blocks only a duplicate ACTIVE profile in the
  // SAME category and surfaces a friendly error inside the wizard.
  const isAdditional = existingProfiles.length > 0;

  return (
    <div className="flex flex-col min-h-screen bg-[#FFFFFF] dark:bg-[#0D0D0D]">
      <Navbar user={user} theme="light" />

      {/* Hero */}
      <div data-reveal="scale" className="bg-[#0249E1] pt-28 pb-12 px-6 text-center animate-fade-up">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-bold uppercase tracking-wider mb-4">
          Join ASIKKO Professionals
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold font-heading text-white mb-3">
          {isAdditional ? "Register in a New Category" : "Create Your Professional Profile"}
        </h1>
        <p className="text-indigo-100/80 text-sm max-w-lg mx-auto">
          {isAdditional
            ? "Add another professional profile in a different category. Each profile is reviewed and verified independently."
            : "Get discovered by thousands of event organisers. It's free to join and create your profile."}
        </p>

        {/* Benefits */}
        <div className="flex flex-wrap justify-center gap-6 mt-6 text-xs font-bold text-white/70 uppercase tracking-wider">
          {[
            "Free Profile",
            "Direct Inquiries",
            "Analytics",
            "Verified Badge",
          ].map((b) => (
            <span key={b} className="flex items-center gap-1.5">
              <CheckCircle className="w-3.5 h-3.5 text-amber-400" /> {b}
            </span>
          ))}
        </div>
      </div>

      <main data-reveal className="flex-1 max-w-3xl mx-auto w-full px-6 py-12">
        {isAdditional && (
          <div className="mb-6 flex items-start gap-3 p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20">
            <Layers className="w-5 h-5 text-indigo-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm text-indigo-600 dark:text-indigo-400">
                You&apos;re adding another professional profile.
              </p>
              <p className="text-xs text-zinc-500 mt-0.5">
                Pick a category you don&apos;t already have an active profile in.{" "}
                <Link href="/professional" className="text-indigo-500 hover:text-indigo-600 font-medium">
                  View your profiles
                </Link>
                .
              </p>
            </div>
          </div>
        )}
        <ProfessionalRegistrationWizard categories={categories} additional={isAdditional} />
      </main>

      {/* Trust footer */}
      <div data-reveal className="border-t border-[#80B0EC] dark:border-white/5 bg-white dark:bg-zinc-900 py-6 px-6">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-8 text-xs text-zinc-400">
          <span>🔒 Your data is secure</span>
          <span>📧 We&apos;ll notify you upon approval</span>
          <span>✅ Free forever — no hidden fees</span>
          <Link href="/professionals" className="press text-indigo-500 hover:text-indigo-600 font-medium flex items-center gap-1 transition-colors">
            Browse professionals <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      <Footer theme="light" />
    </div>
  );
}
