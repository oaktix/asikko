import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import GroupStatus from "@/components/group/GroupStatus";

export const metadata: Metadata = {
  title: "Group payment",
  description: "Pay your share of a group ticket purchase.",
};

export default async function GroupOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-xl px-4 py-12 min-h-[70vh]">
        <GroupStatus groupId={id} />
      </main>
      <Footer />
    </>
  );
}