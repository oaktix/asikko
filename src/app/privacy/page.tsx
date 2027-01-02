import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import type { Metadata } from 'next';

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "Privacy Policy – ASIKKO",
  description: "ASIKKO privacy policy detailing data handling and user rights.",
  openGraph: {
    title: "Privacy Policy – ASIKKO",
    description: "ASIKKO privacy policy detailing data handling and user rights.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy – ASIKKO",
    description: "ASIKKO privacy policy detailing data handling and user rights.",
    images: ["/logo-header.png"]
  }
});

export default async function PrivacyPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Header */}
      <Navbar user={user} theme="light" />

      {/* Content */}
      <main className="flex-1 max-w-3xl mx-auto w-full pt-32 pb-24 px-6 relative space-y-8">
        <div data-reveal className="text-center mb-10">
          <h1 className="text-4xl font-bold font-heading text-[#FF3D1F] tracking-tight">Privacy Policy</h1>
          <p className="text-zinc-500 text-sm mt-2">Last Updated: August 2026</p>
        </div>

        <div className="space-y-8 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed animate-fade-up">
          <p>
            At ASIKKO, we respect your privacy and are committed to protecting your personal data. This privacy policy will inform you as to how we look after your personal data when you visit our website or use our services and tell you about your privacy rights and how the law protects you.
          </p>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">1. Information We Collect</h2>
            <p>
              We collect several types of information from and about users of our platform, including:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Identity and Contact Data:</strong> Includes your first name, last name, email address, and phone number when you register an account, purchase tickets, or sign up as an event organizer.
              </li>
              <li>
                <strong>Organizer Identity Verification Data:</strong> When an organizer applies for identity verification, we collect either a National Identification Number (NIN) or an uploaded identity document, such as a NIN slip, voter&apos;s card, driver&apos;s licence, or international passport. Uploaded documents are kept in private storage.
              </li>
              <li>
                <strong>Payout Bank Details:</strong> The bank name, account number, and account name you provide so that we can pay money owed to you.
              </li>
              <li>
                <strong>FlexPay Refund Bank Details:</strong> When you request a FlexPay refund, we collect the bank name, account number, and account name the refund should be paid to.
              </li>
              <li>
                <strong>Flyer Images:</strong> When an organizer uploads an event flyer to import event details, our AI agent reads the image to fill in those details. The image is processed by a third-party AI provider for this purpose.
              </li>
              <li>
                <strong>Transaction Data:</strong> Details about payments to and from you, and other details of tickets and services you have purchased on our platform. Payment transactions are securely routed and processed through Bachs. We do not store your bank login or card details on our servers.
              </li>
              <li>
                <strong>Technical and Usage Data:</strong> Includes internet protocol (IP) address, login data, browser type and version, time zone setting, operating system and platform, and information about how you use our website and services.
              </li>
              <li>
                <strong>Group Order Data:</strong> When you create or join a group order, we collect the names and email addresses of the group members you add, along with the payment share allocated to each member.
              </li>
              <li>
                <strong>Ticket Transfer Data:</strong> When you transfer a ticket, we collect the recipient&apos;s name and email address, the transfer invitation details, and a record of the transfer (sender, recipient, and timestamps).
              </li>
              <li>
                <strong>FlexPay Chip-In Data:</strong> When you enable a chip-in link on your FlexPay plan, we generate a private link and record each contribution made through it. Contributors see the event and the plan holder&apos;s name; the plan holder sees the contributor&apos;s name and the amount contributed.
              </li>
            </ul>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">2. How We Use Your Information</h2>
            <p>
              We will only use your personal data when the law allows us to. Most commonly, we use your data in the following circumstances:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>To register you as a new customer or event organizer.</li>
              <li>To process and deliver your ticket bookings, including sending booking confirmations, generating secure QR codes, and processing payments.</li>
              <li>To notify you about changes to our service or event updates.</li>
              <li>To enable event organizers to manage their events and verify ticket validity at the entrance.</li>
              <li>To create and manage group orders, including sending each member their share details and issuing tickets to each member once the group completes.</li>
              <li>To send and process ticket transfer invitations, and to update ticket ownership when a recipient accepts a transfer.</li>
              <li>To process FlexPay Chip-In contributions made through a shared link and apply them to the plan holder&apos;s balance.</li>
            </ul>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">3. Group Orders, Ticket Transfers, and FlexPay Chip-In</h2>
            <p>
              <strong>Group Orders.</strong> When you start a group order, you provide the names and email addresses of the people in your group so we can invite them, allocate their share of the cost, and deliver their ticket once the order is complete. Each member sees only their own share and their own ticket; pricing details are shared only as needed to complete the purchase. By adding a member, you confirm you are authorised to provide their details. Members may contact us to update or remove their information.
            </p>
            <p>
              <strong>Ticket Transfers.</strong> When you transfer a ticket, we collect the recipient&apos;s email address to send the transfer invitation and, on acceptance, we update the ticket so it belongs to the recipient. A record of the transfer — sender, recipient, and timestamps — is retained to keep ticket ownership clear and to prevent fraud or disputes. Transfer communications never include payment details. Recipients who do not yet have an ASIKKO account will have one created for them as part of accepting a transfer; this account is subject to this privacy policy.
            </p>
            <p>
              <strong>FlexPay Chip-In.</strong> When you enable a chip-in link on your FlexPay plan, we generate a private link you can share with family or friends. Anyone who opens the link and contributes sees the event and your name (as the plan holder), and their contribution is recorded and applied to your plan balance. Contributors do not need an Asikko account to pay, and we do not require them to provide more information than is needed to process the payment. You are responsible for sharing your chip-in link only with people you trust.
            </p>
            <p>
              Group members and transfer recipients should be aware that their names and email addresses may be shared between the parties to the relevant order or transfer (for example, a transfer recipient&apos;s details are shared with the sender so the transfer can be completed).
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">4. Third Party Services</h2>
            <p>
              We partner with secure third party services to operate our ticketing platform:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Supabase:</strong> Used for secure user authentication, database management, and media storage. All data is protected with strict Row Level Security (RLS) policies.
              </li>
              <li>
                <strong>Bachs:</strong> Processes all secure payment transactions. Transaction data is securely handled by Bachs in accordance with their privacy standards.
              </li>
              <li>
                <strong>Resend:</strong> Used to dispatch ticket confirmation emails containing QR codes.
              </li>
            </ul>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">5. Data Security</h2>
            <p>
              We have put in place appropriate security measures to prevent your personal data from being accidentally lost, used, or accessed in an unauthorized way. All database queries are filtered through strict user-level permissions, and data transmission is encrypted using Secure Sockets Layer (SSL) technology.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">6. Your Legal Rights</h2>
            <p>
              Under certain circumstances, you have rights under data protection laws in relation to your personal data, including the right to request access, correction, erasure, restriction, or transfer of your personal data. You can manage your profile details directly from the user dashboard.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">7. Cookies</h2>
            <p>
              Our website uses cookies to distinguish you from other users of our website. This helps us to provide you with a good experience when you browse our website and also allows us to improve our platform.
            </p>
          </section>

          <section data-reveal className="space-y-3">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 font-heading">8. Contact Us</h2>
            <p>
              If you have any questions about this privacy policy or our privacy practices, please contact us at:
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
