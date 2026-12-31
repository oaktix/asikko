import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { registrationShell } from "@/lib/email";
import { resolvePlatformFeePercent } from "@/lib/fees";

/**
 * Create a group order — "Buy as a group" for paid events.
 *
 * POST /api/group-orders
 * Body: {
 *   event_id, ticket_type, quantity (2–20), split_mode ('equal'|'custom'),
 *   members: [{ email, name?, share_amount? (custom mode) }]
 * }
 *
 * The initiator must be signed in. Shares are computed server-side. Invite
 * emails are sent to each member with a link to the group status page.
 */

export async function POST(req: Request) {
  let body: {
    event_id?: string;
    ticket_type?: string;
    quantity?: number;
    split_mode?: "equal" | "custom";
    members?: Array<{ email: string; name?: string; share_amount?: number }>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const eventId = body.event_id;
  const ticketType = body.ticket_type;
  const quantity = Number(body.quantity);
  const splitMode = body.split_mode === "custom" ? "custom" : "equal";
  const members = Array.isArray(body.members) ? body.members : [];

  if (!eventId || !ticketType) {
    return NextResponse.json({ error: "event_id and ticket_type are required" }, { status: 400 });
  }
  if (!Number.isInteger(quantity) || quantity < 2 || quantity > 20) {
    return NextResponse.json({ error: "Group orders must be between 2 and 20 tickets" }, { status: 400 });
  }
  if (members.length < 1) {
    return NextResponse.json({ error: "At least one member email is required" }, { status: 400 });
  }

  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );

  // Load the event + tier.
  const { data: event } = await admin
    .from("events")
    .select("*")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  // Group orders price from the event's own tiers, which routes don't use.
  if (event.has_departures) {
    return NextResponse.json({ error: "Group buying isn't available for departures yet." }, { status: 400 });
  }

  const tier = (event.ticket_types ?? []).find((t: { name?: string }) => t.name === ticketType);
  if (!tier) return NextResponse.json({ error: "Ticket tier not found" }, { status: 404 });
  if (tier.is_closed) return NextResponse.json({ error: "This ticket tier is closed" }, { status: 400 });

  // Respect per-order bounds.
  const orderMax = Number(event.order_max ?? 10);
  if (quantity > orderMax) {
    return NextResponse.json({ error: `Maximum ${orderMax} tickets per order` }, { status: 400 });
  }

  // Capacity check — the whole group must fit.
  const cap = Number(tier.capacity ?? 0);
  let soldCount = 0;
  if (cap > 0) {
    const { count } = await admin
      .from("tickets")
      .select("*", { count: "exact", head: true })
      .eq("event_id", eventId)
      .in("status", ["active", "used"])
      .filter("ticket_type->>name", "eq", ticketType);
    soldCount = count ?? 0;
    const remaining = cap - soldCount;
    if (quantity > remaining) {
      return NextResponse.json({ error: `Only ${remaining} tickets left for this tier` }, { status: 400 });
    }
  }

  // Effective price (early bird aware) + platform fee split, mirroring checkout.
  let effectivePrice = Number(tier.price);
  const now = new Date();
  const isEarlyBird = tier.early_bird_price !== undefined && tier.early_bird_price !== null;
  const isExpired = tier.early_bird_until ? new Date(tier.early_bird_until) < now : false;
  const hasCapacity = tier.early_bird_capacity ? soldCount < tier.early_bird_capacity : true;
  if (isEarlyBird && !isExpired && hasCapacity) effectivePrice = Number(tier.early_bird_price);

  const subtotal = effectivePrice * quantity;
  const absorbFees = event.absorb_fees || false;
  let defaultFeePercent: number | undefined;
  let zeroFeeMode = false;
  const { data: configData } = await admin
    .from("system_configurations")
    .select("value")
    .eq("key", "platform_markup")
    .maybeSingle();
  if (configData?.value) {
    const val = configData.value as { percentage?: number; zero_fee_mode?: boolean };
    defaultFeePercent = val.percentage;
    zeroFeeMode = val.zero_fee_mode ?? false;
  }
  // Precedence: zero_fee_mode > admin-set per-event override > global default.
  const platformFeePercent = resolvePlatformFeePercent(
    (event as { commission_percent?: number | null }).commission_percent,
    { percentage: defaultFeePercent, zero_fee_mode: zeroFeeMode }
  );
  const F = platformFeePercent / 100;
  let totalAmount = subtotal;
  if (F > 0 && !absorbFees) totalAmount = subtotal * (1 + F);
  totalAmount = Math.round(totalAmount * 100) / 100;

  // Compute per-member shares.
  const memberCount = members.length;
  let membersWithShares: Array<{ email: string; name: string | null; share_amount: number }> = [];
  if (splitMode === "equal" || memberCount !== quantity) {
    const share = Math.round((totalAmount / quantity) * 100) / 100;
    const remainder = Math.round((totalAmount - share * quantity) * 100) / 100;
    membersWithShares = members.map((m, i) => ({
      email: m.email.trim().toLowerCase(),
      name: m.name || null,
      share_amount: i === 0 ? Math.round((share + remainder) * 100) / 100 : share,
    }));
  } else {
    // Custom split — validate it sums to the total.
    const customSum = members.reduce((s, m) => s + Number(m.share_amount ?? 0), 0);
    if (Math.abs(customSum - totalAmount) > 0.05) {
      return NextResponse.json(
        { error: `Custom shares (₦${customSum.toLocaleString()}) must equal the total ₦${totalAmount.toLocaleString()}` },
        { status: 400 },
      );
    }
    membersWithShares = members.map((m) => ({
      email: m.email.trim().toLowerCase(),
      name: m.name || null,
      share_amount: Math.round(Number(m.share_amount ?? 0) * 100) / 100,
    }));
  }

  const expiresAt = new Date(Date.now() + 24 * 3_600_000).toISOString();
  const inviteToken = randomUUID().replace(/-/g, "").slice(0, 32);

  // Insert the group order.
  const { data: group, error: groupErr } = await admin
    .from("group_orders")
    .insert({
      event_id: eventId,
      ticket_type: ticketType,
      quantity,
      total_amount: totalAmount,
      organizer_id: user.id,
      split_mode: splitMode,
      invite_token: inviteToken,
      expires_at: expiresAt,
    })
    .select("*")
    .single();
  if (groupErr) {
    console.error("Group order create error:", groupErr);
    return NextResponse.json({ error: "Could not create group order" }, { status: 500 });
  }

  // Insert members.
  const { data: insertedMembers, error: membersErr } = await admin
    .from("group_order_members")
    .insert(
      membersWithShares.map((m) => ({
        group_order_id: group.id,
        email: m.email,
        share_amount: m.share_amount,
      })),
    )
    .select("*");
  if (membersErr) {
    console.error("Group members insert error:", membersErr);
    await admin.from("group_orders").delete().eq("id", group.id);
    return NextResponse.json({ error: "Could not add group members" }, { status: 500 });
  }

  // Send invite emails (best-effort, never throws).
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";
  const statusUrl = `${siteUrl}/group-orders/${group.id}?invite=${inviteToken}`;
  const { data: initiator } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  for (const m of membersWithShares) {
    try {
      const body = `
        <h2 style="font-size:22px; font-weight:700; color:#111111; margin:0 0 8px 0;">You've been invited to go as a group 🎉</h2>
        <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 24px 0;">
          ${initiator?.full_name ?? "A friend"} started a group purchase for <strong>${event.title}</strong> and you're part of it!
        </p>
        <div style="background:#F5F0E8; border:1px solid #E0DAD0; border-radius:16px; padding:18px 20px; margin-bottom:20px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Event:</strong> ${event.title}</td></tr>
            <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Your share:</strong> ₦${m.share_amount.toLocaleString()}${absorbFees ? "" : " plus a small payment fee"}</td></tr>
            <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Group pays:</strong> ${quantity} × ${ticketType}</td></tr>
          </table>
        </div>
        <a href="${statusUrl}" style="display:inline-block; padding:14px 32px; background:linear-gradient(135deg,#FF3D1F,#E02C10); color:#fff; font-size:15px; font-weight:700; text-decoration:none; border-radius:12px;">View group & pay your share</a>
        <p style="font-size:12px; color:#7A7570; margin:20px 0 0;">The group completes when everyone pays. Members have 24 hours.</p>`;
      await sendEmail(m.email, `You're in ${event.title} — go as a group 🎟️`, registrationShell({
        emoji: "👥",
        tagline: "Buy as a group",
        title: event.title,
        bodyHtml: body,
      }));
    } catch (err) {
      console.error(`Group invite email to ${m.email} failed:`, err);
    }
  }

  return NextResponse.json(
    { success: true, group: { id: group.id, invite_token: inviteToken, status_url: statusUrl, members: insertedMembers } },
    { status: 201 },
  );
}