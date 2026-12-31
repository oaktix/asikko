import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { chargeFor } from "@/lib/fees";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";

/**
 * Group order status.
 *
 * GET /api/group-orders/[id]?invite=<token>
 *   Returns the group, its members (paid status), and event summary.
 *   Authorized via: invite token (query), initiator session, or event organizer.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(req.url);
  const invite = url.searchParams.get("invite");

  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );

  const { data: group, error } = await admin
    .from("group_orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error || !group) return NextResponse.json({ error: "Group order not found" }, { status: 404 });

  // The invite link is enough on its own; otherwise only the initiator may look.
  if (!invite || group.invite_token !== invite) {
    const {
      data: { user },
    } = await (await createClient()).auth.getUser();
    if (!user || user.id !== group.organizer_id) {
      return NextResponse.json({ error: "Open this group from your invite link." }, { status: 403 });
    }
  }

  const { data: members } = await admin
    .from("group_order_members")
    .select("*")
    .eq("group_order_id", id)
    .order("created_at", { ascending: true });

  const { data: event } = await admin
    .from("events")
    .select("id, title, slug, start_date, venue_details, featured_image, organizer_id, absorb_fees")
    .eq("id", group.event_id)
    .maybeSingle();

  return NextResponse.json({
    group,
    members: (members ?? []).map((m) => ({
      ...m,
      /** The share plus the payment fee, unless the organizer covers fees. */
      pay_amount: event?.absorb_fees ? Number(m.share_amount) : chargeFor(Number(m.share_amount)),
    })),
    event,
  });
}