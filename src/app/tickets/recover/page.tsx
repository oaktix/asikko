import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import TicketRecoveryForm from "@/components/tickets/TicketRecoveryForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recover Tickets – ASIKKO",
  description:
    "Lost your ASIKKO tickets? Pick your event or route, enter the email you paid with, and we'll resend them.",
};

export default async function TicketRecoveryPage() {
  // Published events power the picker — newest/upcoming first.
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, title, start_date")
    .eq("status", "published")
    .order("start_date", { ascending: false })
    .limit(100);

  return (
    <>
      <Navbar />
      <main className="min-h-[70vh] bg-[#F5F0E8] dark:bg-[#0D0D0D] py-16 px-6">
        <div className="max-w-md mx-auto">
          <div className="bg-white dark:bg-white/5 rounded-3xl border border-black/[0.06] dark:border-white/10 p-8 shadow-sm">
            <div className="text-center mb-8">
              <h1 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">
                Recover your tickets
              </h1>
              <p className="text-sm text-zinc-500 mt-2 leading-relaxed">
                Pick the event and the email you paid with — we&apos;ll resend everything for
                that one event straight to your inbox.
              </p>
            </div>

            <TicketRecoveryForm events={events ?? []} />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
