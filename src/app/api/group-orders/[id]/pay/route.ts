import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadFeePercent } from "@/lib/checkout/quote";
import { MIN_PAYMENT, chargeFor, processingFeeOn } from "@/lib/fees";

/**
 * Pay a group member's share via the standard checkout.
 *
 * POST /api/group-orders/[id]/pay
 * Body: { member_email, user_id?, guest_name? }
 *
 * Creates a `pending` transaction whose metadata carries
 * `{ group_order_id, group_order_member_id, is_group_payment }`. The payment
 * webhook completes the transaction, marks the member paid, and auto-completes
 * the group when everyone has paid (issuing all tickets at once).
 *
 * Returns { reference, amount } — the client then opens the payment page.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let body: { member_email?: string; user_id?: string; guest_name?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const email = body.member_email?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "member_email is required" }, { status: 400 });

  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );

  const { data: group } = await admin
    .from("group_orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!group) return NextResponse.json({ error: "Group order not found" }, { status: 404 });
  if (group.status === "complete") {
    return NextResponse.json({ error: "This group has already been completed" }, { status: 400 });
  }
  if (group.status === "cancelled" || group.status === "expired") {
    return NextResponse.json({ error: "This group order is no longer active" }, { status: 400 });
  }

  const { data: member } = await admin
    .from("group_order_members")
    .select("*")
    .eq("group_order_id", id)
    .eq("email", email)
    .maybeSingle();
  if (!member) return NextResponse.json({ error: "You're not part of this group" }, { status: 403 });
  if (member.status === "paid") {
    return NextResponse.json({ error: "Your share is already paid" }, { status: 409 });
  }

  // Capacity sanity check before charging.
  const { data: event } = await admin
    .from("events")
    .select("ticket_types, commission_percent, absorb_fees")
    .eq("id", group.event_id)
    .maybeSingle();
  const tier = (event?.ticket_types ?? []).find(
    (t: { name?: string }) => t.name === group.ticket_type,
  ) as { capacity?: number | null } | undefined;
  if (tier?.capacity && Number(tier.capacity) > 0) {
    const { count } = await admin
      .from("tickets")
      .select("*", { count: "exact", head: true })
      .eq("event_id", group.event_id)
      .in("status", ["active", "used"])
      .filter("ticket_type->>name", "eq", group.ticket_type);
    if ((count ?? 0) >= Number(tier.capacity)) {
      return NextResponse.json({ error: "Tickets for this tier are now sold out" }, { status: 409 });
    }
  }

  const reference = `GRP-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const share = Number(member.share_amount);
  const absorb = event?.absorb_fees === true;
  const amount = absorb ? share : chargeFor(share);
  if (amount < MIN_PAYMENT) {
    return NextResponse.json({ error: `The smallest payment we can take is ₦${MIN_PAYMENT}.` }, { status: 400 });
  }
  const processingFee = absorb ? processingFeeOn(share) : Math.round((amount - share) * 100) / 100;
  // The share already includes our fee unless the organizer absorbs it.
  const percent = await loadFeePercent(admin, event ?? {});
  const platformFee =
    Math.round((absorb ? (share * percent) / 100 : share - share / (1 + percent / 100)) * 100) / 100;
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();

  const metadata = {
    email,
    ticket_type_name: group.ticket_type,
    quantity: 1,
    guest_name: body.guest_name || null,
    user_id: user?.id ?? null,
    group_order_id: group.id,
    group_order_member_id: member.id,
    is_group_payment: true,
  };

  const { error: txErr } = await admin
    .from("transactions")
    .insert({
      reference,
      buyer_id: user?.id ?? null,
      event_id: group.event_id,
      amount,
      platform_fee: platformFee,
      processing_fee: processingFee,
      provider: "bachs",
      vendor_net: Math.round((amount - platformFee - processingFee) * 100) / 100,
      status: "pending",
      payment_channel: JSON.stringify(metadata),
    });
  if (txErr) {
    console.error("Group pay transaction error:", txErr);
    return NextResponse.json({ error: "Could not initialize payment" }, { status: 500 });
  }

  return NextResponse.json({ success: true, reference, amount });
}