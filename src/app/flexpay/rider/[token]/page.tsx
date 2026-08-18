import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import RiderPayPanel from "@/components/flexpay/RiderPayPanel";

export const metadata: Metadata = {
  title: "Contribute to a ticket",
  description: "Help a friend pay for their event ticket — no Asikko account needed.",
};

export default async function RiderLandingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return (
    <>
      <Navbar />
      <main className="min-h-[70vh] mx-auto w-full max-w-md px-4 py-12">
        <RiderPayPanel token={token} />
      </main>
      <Footer />
    </>
  );
}