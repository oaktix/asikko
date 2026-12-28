import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";

/**
 * FlexPay Rider / Pocket — generate or toggle a shareable rider link.
 *
 * POST /api/flexpay/[planId]/rider-link  { enabled: boolean }
 *   Enabling generates (or reuses) `rider_token` on the plan and returns the
 *   shareable URL. Disabling clears the token so existing links stop working.
 *
 * Only the plan holder (or an admin) may toggle it.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ planId: string }> },
) {
  const { planId } = await params;
  let body: { enabled?: boolean };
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

  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );

  const { data: plan } = await admin
    .from("payment_plans")
    .select("*")
    .eq("id", planId)
    .maybeSingle();
  if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";
  if (plan.user_id !== user.id && !isAdmin) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const enabled = Boolean(body.enabled);

  if (enabled) {
    // Reuse existing token if already enabled (stable share URL).
    const token = plan.rider_token ?? randomUUID().replace(/-/g, "");
    const { error } = await admin
      .from("payment_plans")
      .update({ rider_enabled: true, rider_token: token })
      .eq("id", planId);
    if (error) return NextResponse.json({ error: "Could not enable rider link" }, { status: 500 });
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";
    return NextResponse.json({ enabled: true, riderUrl: `${siteUrl}/flexpay/rider/${token}` });
  }

  const { error } = await admin
    .from("payment_plans")
    .update({ rider_enabled: false, rider_token: null })
    .eq("id", planId);
  if (error) return NextResponse.json({ error: "Could not disable rider link" }, { status: 500 });
  return NextResponse.json({ enabled: false, riderUrl: null });
}