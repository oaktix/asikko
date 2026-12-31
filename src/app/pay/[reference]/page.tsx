import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminSupabase } from "@/lib/supabase/admin";
import { HOLD_MINUTES } from "@/lib/checkout/quote";
import PayClient from "./PayClient";

export const metadata: Metadata = { title: "Pay — ASIKKO", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Hosted payment page for embeds, event websites and sponsorships. */
export default async function PayPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const { data: tx } = await adminSupabase()
    .from("transactions")
    .select("reference, amount, platform_fee, processing_fee, status, created_at, payment_channel, source_embed_id, events(title, absorb_fees)")
    .eq("reference", reference)
    .maybeSingle();
  if (!tx) notFound();

  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(tx.payment_channel ?? "{}");
  } catch {
    // Fulfilled orders no longer carry checkout metadata.
  }

  let returnUrl: string | null = typeof meta.return_path === "string" ? meta.return_path : null;
  if (tx.source_embed_id) {
    const { data: embed } = await adminSupabase()
      .from("event_embeds")
      .select("page_url")
      .eq("id", tx.source_embed_id)
      .maybeSingle();
    returnUrl = embed?.page_url ?? null;
  }

  const event = (Array.isArray(tx.events) ? tx.events[0] : tx.events) as { title?: string; absorb_fees?: boolean } | null;
  const processing = Number(tx.processing_fee ?? 0);
  const fees = meta.is_site_purchase || meta.is_flexpay ? processing : event?.absorb_fees ? 0 : processing + Number(tx.platform_fee ?? 0);
  const holdEnds = new Date(tx.created_at).getTime() + HOLD_MINUTES * 60_000;

  return (
    <main data-bare-page className="grid min-h-dvh place-items-center bg-[#F5F0E8] p-4 text-zinc-900">
      <PayClient
        reference={tx.reference}
        amount={Number(tx.amount)}
        fees={fees}
        status={tx.status}
        title={String(meta.title ?? event?.title ?? "Your order")}
        detail={String(meta.detail ?? (meta.ticket_type_name ? `${meta.quantity} x ${meta.ticket_type_name}` : ""))}
        holdEnds={meta.is_site_purchase ? null : holdEnds}
        returnUrl={returnUrl}
      />
    </main>
  );
}
