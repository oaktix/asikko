import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import TemplateGallery from "@/components/sites/TemplateGallery";

export const metadata: Metadata = {
  title: "Event website templates | ASIKKO",
  description: "See every event website template with sample content, and try your own colours and fonts.",
};

export default async function TemplatesPage() {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F0E8] text-zinc-900 dark:bg-[#0D0D0D] dark:text-zinc-100">
      <Navbar user={user} theme="light" />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-24 pt-32">
        <h1 className="max-w-2xl font-heading text-4xl font-extrabold leading-tight md:text-5xl">Pick a look for your event website</h1>
        <p className="mb-12 mt-4 max-w-xl text-zinc-600 dark:text-zinc-400">
          Open a template to try your colours and fonts. Building is free, and you only{" "}
          <Link href="/features/event-websites" className="font-bold underline">pay when you publish</Link>.
        </p>
        <TemplateGallery />
      </main>
      <Footer theme="light" />
    </div>
  );
}
