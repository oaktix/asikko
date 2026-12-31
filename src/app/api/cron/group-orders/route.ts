/**
 * Group orders expiry — Vercel Cron (hourly).
 *
 * Pending groups past their 24h expiry are cancelled; members still marked
 * 'invited' become 'expired'. Paid members are preserved (their captured
 * payment references remain refundable via the admin refund flow).
 */
import { isCronAuthorized } from "@/lib/cron-auth";
import { monitored } from "@/lib/cron-monitor";
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const GET = monitored("group-orders", run);

async function run(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!isCronAuthorized(authHeader)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );
  const now = new Date();

  const { data: stale } = await admin
    .from("group_orders")
    .select("id")
    .in("status", ["pending", "partial"])
    .lt("expires_at", now.toISOString())
    .limit(200);

  if (!stale || stale.length === 0) {
    return NextResponse.json({ expired: 0 });
  }

  const ids = stale.map((g) => g.id);
  await admin
    .from("group_order_members")
    .update({ status: "expired" })
    .in("group_order_id", ids)
    .neq("status", "paid");
  await admin.from("group_orders").update({ status: "expired" }).in("id", ids);

  return NextResponse.json({ expired: ids.length });
}