import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import type { Metadata } from 'next';

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "Terms of Service – ASIKKO",
  description: "ASIKKO terms of service outlining user responsibilities and platform policies.",
  openGraph: {
    title: "Terms of Service – ASIKKO",
    description: "ASIKKO terms of service outlining user responsibilities and platform policies.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms of Service – ASIKKO",
    description: "ASIKKO terms of service outlining user responsibilities and platform policies.",
    images: ["/logo-header.png"]
  }
});

export default async function TermsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Header */}
      <Navbar user={user} theme="light" />

      {/* Content */}
      <main className="flex-1 max-w-3xl mx-auto w-full pt-32 pb-24 px-6 relative space-y-8">
        <div data-reveal className="text-center mb-10">
          <h1 className="text-4xl font-bold font-heading text-[#FF3D1F] tracking-tight">Terms of Service</h1>
          <p className="text-zinc-500 text-sm mt-2">Last Updated: December 2026</p>
        </div>

        <div className="space-y-8 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed animate-fade-up">
          <p>
            Welcome to ASIKKO. By using our website, services, or mobile applications, you agree to comply with and be bound by the following terms and conditions. Please read these terms carefully before accessing or using our platform.
          </p>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">1. Introduction</h2>
            <p>
              ASIKKO provides an online platform that enables users to discover, share, and purchase tickets to events, and allows event organizers and vendors to create, promote, and sell tickets to their events.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">2. Account Registration</h2>
            <p>
              To access certain features of the platform, you must register for an account. You agree to provide accurate, current, and complete information during the registration process and to keep your account credentials secure. You are responsible for all activities that occur under your account.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">3. Ticket Purchases and Payment Processing</h2>
            <p>
              All ticket transactions on ASIKKO are securely routed and processed through our payment provider, Bachs, by bank transfer or OPay. By purchasing a ticket, you agree to pay the listed ticket price plus any applicable service fees. 
            </p>
            <p>
              Each payment carries the ASIKKO platform fee and a payment processing fee of 1.5 percent, capped at ₦2,000 per payment. Fees are shown before you choose a ticket and again before you pay. An organizer may choose to cover these fees for you.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">4. Multi-Ticket (Group) Orders</h2>
            <p>
              For eligible events, you may purchase multiple tickets in a single order ("Group Order"). When you create a Group Order, you may assign each ticket to a group member by providing their name and email address. By providing another person&apos;s details, you confirm that you are authorised to do so and that they have consented to receive the applicable communications and tickets from ASIKKO.
            </p>
            <p>
              In a Group Order, each member pays their own share of the total through a secure payment link. The order completes when all members have paid their shares, at which point each member receives their own ticket. Group Orders expire twenty-four (24) hours after creation; if a Group Order is not fully paid within that window, no tickets are issued and any amounts already paid are handled in line with the event organizer&apos;s refund policy (or the FlexPay terms, where applicable).
            </p>
            <p>
              The purchaser owns the financial order and is responsible for its completion. Each ticket holder owns their individual ticket and is responsible for attending with it. You agree not to create Group Orders for members without their knowledge or consent.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">5. Ticket Transfers</h2>
            <p>
              Only the ticket holder — the person to whom the ticket is assigned — may transfer a ticket. To transfer, the holder provides the recipient&apos;s name and email address, and the recipient is sent a secure invitation link to review and accept the ticket.
            </p>
            <p>
              Ownership of a ticket changes only when the recipient accepts the transfer. Until acceptance, the ticket remains with the sender and nothing changes. Upon acceptance, the sender&apos;s existing ticket and QR code are cancelled and a new ticket and QR code are issued to the recipient. Recipients who do not already have an ASIKKO account may be required to create or verify an account (including a guest account) in order to accept a transfer.
            </p>
            <p>
              Transfers are recorded, including the sender, recipient, and timestamps, and are final once accepted. Transfer communications never include payment or pricing information. Tickets are only available for transfer where the ticket has been issued and the holder is eligible to transfer it; for example, FlexPay tickets are transferable only once the plan has been fully paid and the ticket issued. ASIKKO does not guarantee that every ticket is transferable, and transferred tickets remain subject to the event organizer&apos;s refund and admission policies.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">6. Vendor Payouts and Withdrawals</h2>
            <p>
              Ticket earnings become available when the event ends. For transport routes, the earnings from each trip become available when that trip departs. Organizers can then request a withdrawal to their linked Nigerian bank account, and the money is sent within 24 hours of the request, once identity checks are complete.
            </p>
            <p>
              Earnings from FlexPay plans also need the plan to be fully paid or closed. If an event or trip is cancelled, its earnings stay locked while refunds are settled. Changing an event to an earlier end date does not make earnings from existing sales available sooner. Sales made before this rule took effect keep the terms they were sold under.
            </p>
            <p>
              For each withdrawal transaction processed on our platform, a flat fee of 50 Naira (₦50) will be charged to cover administrative and banking network costs. This withdrawal charge is deducted automatically from the payout request amount.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">7. Cancellations, Postponements, and Refunds</h2>
            <p>
              Refund policies are set and managed entirely by the individual event organizers. ASIKKO does not establish refund timelines, nor do we issue automatic refunds. In the event of a cancellation or postponement, buyers must contact the event organizer directly to initiate refund procedures.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">8. User Conduct and Responsibilities</h2>
            <p>
              You agree not to use the platform for any illegal purpose or in any way that violates these terms. Event organizers must ensure that all event details, descriptions, locations, and ticket availability limits are accurate and do not mislead customers.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">9. Limitation of Liability</h2>
            <p>
              ASIKKO is a venue hosting and ticketing software. We are not responsible for the actual hosting, execution, quality, safety, or legality of any event promoted on the platform. Any issues arising from the event itself are solely between the ticket buyer and the event organizer.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">10. Contact Information</h2>
            <p>
              If you have any questions or feedback regarding these terms, please contact us at:
            </p>
            <p className="font-semibold text-zinc-800 dark:text-zinc-100">
              Email: hello@asikko.com<br />
              Location: Ibadan, Nigeria
            </p>
          </section>
        </div>
      </main>

      {/* Footer */}
      <Footer theme="light" />
    </div>
  );
}
