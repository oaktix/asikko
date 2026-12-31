import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { sendWithdrawalStatusEmail } from "@/lib/email";
import { buildEmailMap } from "@/lib/admin/users";

// GET: list withdrawals, optional status filter
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");

  // Authorize admin
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = profile?.role;
  if (role !== "admin" && role !== "super_admin") {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  // Use service role to bypass RLS
  const admin = createAdminSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, getSupabaseSecretKey());
  const query = admin.from("withdrawals").select("id, vendor_id, amount, requested_at, status, processed_at, kind, transfer_reference");
  if (status) query.eq("status", status);
  const { data: withdrawals, error } = await query.order("requested_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const vendorIds = Array.from(new Set((withdrawals || []).map((w: any) => w.vendor_id).filter(Boolean)));
  const profileMap = new Map<string, any>();

  if (vendorIds.length > 0) {
    const { data: profiles, error: pError } = await admin
      .from("profiles")
      .select("id, full_name, phone, role, vendor_details")
      .in("id", vendorIds);
    if (!pError && profiles) {
      for (const p of profiles) {
        profileMap.set(p.id, p);
      }
    }
  }

  let emailById = new Map<string, string>();
  try {
    emailById = await buildEmailMap();
  } catch (err) {
    console.error("Failed to build email map for withdrawals:", err);
  }

  const enrichedWithdrawals = (withdrawals || []).map((w: any) => {
    const p = profileMap.get(w.vendor_id);
    const vd = (p?.vendor_details as Record<string, any> | null) || {};
    return {
      ...w,
      vendor: {
        id: w.vendor_id,
        name: p?.full_name || vd?.business_name || "Unknown Vendor",
        email: emailById.get(w.vendor_id) || null,
        phone: p?.phone || null,
        bank_name: vd?.payout_bank_name || vd?.payout_bank || null,
        account_number: vd?.payout_account_number || null,
        account_name: vd?.payout_account_name || null,
        business_name: vd?.business_name || null,
      },
    };
  });

  return NextResponse.json({ withdrawals: enrichedWithdrawals });
}

// POST: approve or reject a withdrawal
export async function POST(request: Request) {
  const { id, action, transfer_reference } = await request.json();
  if (!id || !["approve", "reject"].includes(action)) {
    return NextResponse.json({ error: "Missing id or action" }, { status: 400 });
  }

  // Authorize admin (same as GET)
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = profile?.role;
  if (role !== "admin" && role !== "super_admin") {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  const admin = createAdminSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, getSupabaseSecretKey());

  const reference = String(transfer_reference ?? "").trim().slice(0, 120);
  if (action === "approve" && !reference) {
    return NextResponse.json({ error: "Add the bank transfer reference first." }, { status: 400 });
  }

  const newStatus = action === "approve" ? "approved" : "rejected";
  // Only a pending request can change, so two admins can't both pay it.
  const { data: changed, error } = await admin
    .from("withdrawals")
    .update({ status: newStatus, processed_at: new Date().toISOString(), ...(action === "approve" ? { transfer_reference: reference } : {}) })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (!changed?.length) return NextResponse.json({ error: "This request has already been handled." }, { status: 409 });

  // Fetch withdrawal details for email with error handling
  const { data: wd, error: wdError } = await admin
    .from("withdrawals")
    .select("vendor_id, amount")
    .eq("id", id)
    .single();

  if (wdError || !wd) {
    console.error('Failed to fetch withdrawal for email', wdError);
    return NextResponse.json({ success: true, status: newStatus });
  }

  // Fetch vendor email reliably from Auth Admin SDK
  try {
    const { data: authUserData } = await admin.auth.admin.getUserById(wd.vendor_id);
    const vendorEmail = authUserData?.user?.email;
    if (vendorEmail) {
      await sendWithdrawalStatusEmail(vendorEmail, wd.amount, newStatus as any);
    }
  } catch (emailErr) {
    console.error("Failed to fetch user email or send withdrawal notification:", emailErr);
  }

  return NextResponse.json({ success: true, status: newStatus });
}
