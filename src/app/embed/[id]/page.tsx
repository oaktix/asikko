import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminSupabase } from "@/lib/supabase/admin";
import { loadTicketForm } from "@/lib/checkout/public-form";
import TicketForm from "@/components/checkout/TicketForm";
import EmbedFrame from "./EmbedFrame";

export const metadata: Metadata = { title: "Get tickets", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Framed by organizers' websites. Middleware decides which sites may frame it. */
export default async function EmbedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: embed } = await adminSupabase()
    .from("event_embeds")
    .select("id, active, events(*)")
    .eq("id", id)
    .maybeSingle();
  const event = embed && (Array.isArray(embed.events) ? embed.events[0] : embed.events);
  if (!embed || !event) notFound();

  const form = await loadTicketForm(event, embed.id);
  if (!embed.active) form.closedMessage = "Registration isn't available here";

  return (
    <EmbedFrame>
      <h1 className="mb-4 font-heading text-xl font-extrabold">{event.title}</h1>
      <TicketForm {...form} />
      <p className="mt-5 text-center text-xs text-zinc-500">
        Tickets by{" "}
        <a href={form.siteUrl} target="_blank" rel="noopener" className="font-bold text-zinc-700 underline">
          Asikko
        </a>
      </p>
    </EmbedFrame>
  );
}
