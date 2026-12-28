import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createOrder } from "@/lib/orders/issue";
import { registrationShell, sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/checkout/public-form";
import { esc } from "@/lib/html";

/** Paid sponsorship: turn the gift link on. Safe to run again after a crash. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fulfilSponsorship(supabase: SupabaseClient, tx: any, metadata: any): Promise<NextResponse> {
  const { data: s } = await supabase
    .from("ticket_sponsorships")
    .select("*, events(title)")
    .eq("id", metadata.sponsorship_id)
    .maybeSingle();
  if (!s) return NextResponse.json({ error: "Sponsorship not found" }, { status: 500 });

  const { error: txError } = await supabase
    .from("transactions")
    .update({ status: "success", paid_at: new Date().toISOString() })
    .eq("id", tx.id);
  if (txError) throw new Error(txError.message);
  if (s.status === "active") return NextResponse.json({ success: true, sponsorship: true });

  const { data: existing } = await supabase.from("orders").select("id").eq("reference", tx.reference).limit(1).maybeSingle();
  const order =
    existing ??
    (await createOrder(supabase, {
      purchaserId: s.sponsor_id,
      eventId: s.event_id,
      reference: tx.reference,
      status: "paid",
      settlementStatus: "immediate",
      subtotal: Number(tx.amount),
      discountAmount: 0,
      platformFee: Number(tx.platform_fee ?? 0),
      total: Number(tx.amount),
      vendorNet: Number(tx.vendor_net ?? 0),
      quantity: s.quantity,
      metadata: { ticket_type_name: s.tier_name, sponsorship_id: s.id },
    }));
  if (!order) return NextResponse.json({ error: "Could not create the order" }, { status: 500 });

  await supabase.from("transactions").update({ order_id: order.id }).eq("id", tx.id);
  const { error } = await supabase
    .from("ticket_sponsorships")
    .update({ status: "active", order_id: order.id })
    .eq("id", s.id);
  if (error) throw new Error(error.message);
  // Unclaimed seats are now counted through the sponsorship itself.
  await supabase.rpc("claim_ticket_reservation", { p_reference: tx.reference });

  const link = `${siteUrl()}/gift/${s.slug}`;
  const event = (Array.isArray(s.events) ? s.events[0] : s.events) as { title?: string } | null;
  await sendEmail(
    metadata.email,
    `Your ${s.quantity} sponsored ticket${s.quantity === 1 ? " is" : "s are"} ready to share`,
    registrationShell({
      emoji: "🎁",
      tagline: "Sponsored tickets",
      title: "Your gift link is live",
      bodyHtml: `
        <h2 style="font-size:22px;color:#111111;margin:0 0 8px;">Thank you, ${esc(s.sponsor_name)}!</h2>
        <p style="font-size:14px;color:#7A7570;line-height:1.6;">You've sponsored ${s.quantity} × ${esc(s.tier_name)} for <strong>${esc(event?.title)}</strong>. Share this link and each person can claim one free ticket:</p>
        <p style="margin:20px 0;"><a href="${link}" style="display:inline-block;padding:14px 28px;background:#FF3D1F;color:#fff;font-weight:700;text-decoration:none;border-radius:12px;">Open your gift link</a></p>
        <p style="font-size:13px;color:#7A7570;word-break:break-all;">${link}</p>
        <p style="font-size:13px;color:#7A7570;">Unclaimed tickets expire when the event starts and aren't refunded.</p>`,
    }),
  );
  return NextResponse.json({ success: true, sponsorship: true });
}
