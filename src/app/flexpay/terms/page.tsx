import { ArrowLeft, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Asikko FlexPay — Terms & Conditions",
  description:
    "The terms governing Asikko FlexPay: minimum payments, reservations, ticket issuance, deadlines, escrow, organizer settlement and refunds.",
  openGraph: {
    title: "Asikko FlexPay — Terms & Conditions",
    description: "The terms governing Asikko FlexPay reservations, payments and refunds.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "Asikko FlexPay" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: "Asikko FlexPay — Terms & Conditions",
    description: "The terms governing Asikko FlexPay reservations, payments and refunds.",
    images: ["/logo-header.png"],
  },
};

const SECTIONS: { id: string; heading: string; body: React.ReactNode }[] = [
  {
    id: "minimum-payment",
    heading: "1. Minimum payment",
    body: (
      <p>
        To start a FlexPay plan, your first payment must be at least{" "}
        <strong>30% of the total</strong> — that is, the ticket price plus any applicable platform
        fee. Plans cannot be started with less than this amount.
      </p>
    ),
  },
  {
    id: "reservation",
    heading: "2. Reservation policy",
    body: (
      <p>
        A successful first payment <strong>reserves your ticket</strong> and immediately reduces the
        available inventory for that event. Your ticket is held for you from that moment, but it is{" "}
        <strong>not delivered</strong> until your plan is fully paid.
      </p>
    ),
  },
  {
    id: "reservation-deposit",
    heading: "3. Reservation deposit",
    body: (
      <>
        <p>
          Your <strong>first FlexPay payment</strong> (at least 30% of the total) is a{" "}
          <strong>reservation deposit</strong>. It reserves your selected ticket(s) and immediately
          removes them from available inventory.
        </p>
        <p>
          Because the organizer commits those seats to you from that moment, the reservation deposit is{" "}
          <strong>non-refundable</strong> — whether or not you later complete the plan. Any approved
          refund applies <strong>only to eligible installments paid after the deposit</strong>, less
          applicable processing fees.
        </p>
        <p>By choosing FlexPay, you acknowledge and accept this reservation policy.</p>
      </>
    ),
  },
  {
    id: "ticket-issuance",
    heading: "4. Ticket issuance",
    body: (
      <p>
        Your QR ticket is generated <strong>only once your plan is fully paid</strong>. At that point
        the plan moves to the status <em>&ldquo;Ticket Issued&rdquo;</em> and the ticket is delivered
        to you automatically.
      </p>
    ),
  },
  {
    id: "payment-deadline",
    heading: "5. Payment deadline",
    body: (
      <p>
        You may pay the balance in <strong>any amounts</strong> and across{" "}
        <strong>any number of payments</strong>, at any time up to the official event start time. There
        is no fixed schedule — pay at the pace that works for you, provided the plan is completed before
        the event begins.
      </p>
    ),
  },
  {
    id: "automatic-cancellation",
    heading: "6. Automatic cancellation",
    body: (
      <p>
        At the <strong>exact event start time</strong>, any plan that is not fully paid is{" "}
        <strong>automatically cancelled</strong>. No ticket or QR code is issued for a cancelled plan.
      </p>
    ),
  },
  {
    id: "forfeiture",
    heading: "7. Forfeiture of amounts paid",
    body: (
      <p>
        If a plan is incomplete when the event starts, the amounts already paid toward that plan are{" "}
        <strong>forfeited</strong>. We encourage you to complete your plan in good time so this does not
        happen.
      </p>
    ),
  },
  {
    id: "escrow",
    heading: "8. Escrow & organizer settlement",
    body: (
      <>
        <p>
          Installment payments made through FlexPay are <strong>held in escrow by Asikko</strong> and
          are <strong>not released to the organizer immediately</strong>. This hold exists so that
          refunds can be processed cleanly while a plan is still in progress.
        </p>
        <p>
          Held funds are released to the organizer&apos;s wallet only when{" "}
          <strong>(a)</strong> the plan is fully paid, or <strong>(b)</strong> the event has started.
          Until then the funds remain in escrow. Released funds can be withdrawn once the event ends.
        </p>
        <p>
          Organizers can see their pending (held) installment balances on their dashboard, and receive
          an <strong>email notification</strong> when held funds are moved into their wallet.
        </p>
      </>
    ),
  },
  {
    id: "refunds",
    heading: "9. Refund policy",
    body: (
      <ul>
        <li>Refunds are <strong>manual and admin-processed</strong>.</li>
        <li>Requests must be made <strong>at least 48 hours before the event</strong>.</li>
        <li>Processing typically takes around <strong>24 hours</strong>.</li>
        <li>
          <strong>Your reservation deposit (the first payment) is never refunded</strong> — see
          section 3.
        </li>
        <li>
          <strong>Only plans that are not yet fully paid qualify.</strong> An approved refund returns{" "}
          <strong>only the installments paid after the deposit, minus processing fees</strong> — i.e.
          refund = total paid − reservation deposit − processing fees.
        </li>
        <li>
          <strong>Fully paid tickets cannot be refunded through FlexPay</strong> — once a plan is
          complete, the funds are settled to the organizer&apos;s wallet.
        </li>
      </ul>
    ),
  },
  {
    id: "organizer-responsibilities",
    heading: "10. Organizer responsibilities",
    body: (
      <ul>
        <li>FlexPay is enabled by default; organizers may switch it off per event at their discretion.</li>
        <li>
          Organizers are responsible for delivering the event as advertised and for honouring tickets
          issued through FlexPay.
        </li>
        <li>
          Organizers acknowledge that installment funds are held in escrow and settled to their wallet
          as described in Section 7.
        </li>
      </ul>
    ),
  },
  {
    id: "platform-responsibilities",
    heading: "11. Platform responsibilities",
    body: (
      <ul>
        <li>Asikko processes all FlexPay payments securely and holds installment funds in escrow.</li>
        <li>
          Asikko issues QR tickets automatically on full payment and notifies organizers when held
          funds are released.
        </li>
        <li>
          Asikko administers refunds in line with this policy but is not responsible for the conduct or
          cancellation of an event by an organizer.
        </li>
      </ul>
    ),
  },
  {
    id: "chip-in",
    heading: "12. FlexPay Chip-In (contributions by others)",
    body: (
      <>
        <p>
          <strong>FlexPay Chip-In</strong> lets you generate a private shareable link for your FlexPay
          plan and invite other people (&ldquo;contributors&rdquo;) to contribute money toward your
          balance. You may enable or disable your chip-in link at any time from your FlexPay dashboard.
        </p>
        <p>
          Contributions made through a chip-in link are applied directly to your plan&apos;s balance and
          are subject to the same rules as your own payments in these terms, including escrow, the
          payment deadline, and automatic cancellation if the plan is not fully paid by the event start
          time. Contributors do <strong>not</strong> receive a ticket, any ownership interest, or any
          right to the ticket or event.
        </p>
        <p>
          By sharing a chip-in link you confirm that you have informed contributors that their payment
          is made toward your ticket and is non-refundable in line with these terms. You are responsible
          for how and with whom you share your chip-in link.
        </p>
      </>
    ),
  },
];

export default async function FlexPayTermsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100">
      <Navbar user={user} theme="light" />

      <main className="flex-1 w-full">
        <div className="mx-auto w-full max-w-3xl px-6 pt-32 pb-24">
          <Link
            href="/flexpay"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#FF3D1F] transition-colors hover:text-[#FF3D1F]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to FlexPay
          </Link>

          <div className="mt-6">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF3D1F] bg-white px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-[#A89F8F] dark:border-white/10 dark:bg-zinc-900">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FF3D1F]" /> Legal
            </span>
            <h1 className="mt-5 font-heading text-3xl font-extrabold tracking-tight md:text-4xl">
              Asikko FlexPay — Terms &amp; Conditions
            </h1>
          </div>

          <div className="mt-6 rounded-2xl border border-[#FF3D1F]/20 bg-[#FF3D1F]/[0.06] p-5">
            <p className="text-sm font-semibold leading-relaxed text-zinc-700 dark:text-zinc-200">
              By choosing Asikko FlexPay at checkout you agree to these Terms.
            </p>
          </div>

          <div className="mt-10 space-y-10">
            {SECTIONS.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-28">
                <h2 className="font-heading text-xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
                  {s.heading}
                </h2>
                <div className="prose-flexpay mt-3 space-y-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300 [&_li]:ml-1 [&_strong]:font-bold [&_strong]:text-zinc-900 dark:[&_strong]:text-zinc-100 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
                  {s.body}
                </div>
              </section>
            ))}
          </div>

          <div className="mt-14 border-t border-[#FF3D1F] pt-8 dark:border-white/10">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Questions about FlexPay?{" "}
              <Link href="/flexpay" className="font-bold text-[#FF3D1F] hover:text-[#FF3D1F]">
                Read the overview
              </Link>{" "}
              or reach out to our team.
            </p>
          </div>
        </div>
      </main>

      <Footer theme="light" />
    </div>
  );
}
