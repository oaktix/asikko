import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Cancel a group order.
 *
 * POST /api/group-orders/[id]/cancel
 *   Initiator (or event organizer / admin) cancels the group. Members marked
 *   as 'expired' so their status board reflects it. Paid members' shares are
 *   NOT auto-refunded here — captured references remain refundable via the
 *   admin refund flow.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );

  const { data: group } = await admin
    .from("group_orders")
    .select("*, events(organizer_id)")
    .eq("id", id)
    .maybeSingle();
  if (!group) return NextResponse.json({ error: "Group order not found" }, { status: 404 });

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";
  const isOrganizer = group.events?.organizer_id === user.id;
  if (group.organizer_id !== user.id && !isAdmin && !isOrganizer) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  if (group.status === "complete") {
    return NextResponse.json({ error: "Cannot cancel a completed group" }, { status: 400 });
  }

  await admin.from("group_orders").update({ status: "cancelled" }).eq("id", id);
  await admin
    .from("group_order_members")
    .update({ status: "expired" })
    .eq("group_order_id", id)
    .neq("status", "paid");

  return NextResponse.json({ success: true });
}