/**
 * Asikko Amplify — affiliate withdrawal requests (reuses the shared withdrawals
 * table via kind='affiliate').
 *
 * POST { amount } — auth + KYC approved required. Balance = approved commission
 *   minus pending/approved affiliate withdrawals (via the
 *   affiliate_withdrawable_balance(uuid) rpc). Inserts a withdrawals row with
 *   vendor_id=user.id, kind='affiliate'. Reuses sendWithdrawalRequestedEmail.
 * GET — lists the affiliate's kind='affiliate' withdrawals.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { sendWithdrawalRequestedEmail } from "@/lib/email";

const WITHDRAWAL_FEE = 50; // mirrors the organizer withdrawal flow (₦50 charge).

async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function GET() {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const admin = adminSupabase();
    const { data, error } = await admin
      .from("withdrawals")
      .select("id, amount, requested_at, status, processed_at, kind")
      .eq("vendor_id", user.id)
      .eq("kind", "affiliate")
      .order("requested_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const { data: balance } = await admin.rpc("affiliate_withdrawable_balance", {
      p_affiliate_id: user.id,
    });

    return NextResponse.json({
      withdrawals: data ?? [],
      withdrawable: Number(balance) || 0,
    });
  } catch (err) {
    console.error("⚠ amplify: affiliate withdrawals GET threw:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let body: { amount?: number };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Invalid withdrawal amount" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("vendor_details")
      .eq("id", user.id)
      .maybeSingle();

    const vd = (profile?.vendor_details as Record<string, unknown> | null) || {};

    // Require approved KYC.
    const kyc = (vd.kyc as { status?: string } | undefined) || {};
    if (kyc.status !== "approved") {
      return NextResponse.json(
        { error: "Please complete identity verification (KYC) before withdrawing." },
        { status: 403 },
      );
    }

    // Require a payout account on file.
    if (!vd.payout_account_number) {
      return NextResponse.json(
        { error: "Please link your payout bank method first." },
        { status: 400 },
      );
    }

    const admin = adminSupabase();

    // Authoritative withdrawable balance (approved commission − affiliate withdrawals).
    const { data: balanceRaw } = await admin.rpc("affiliate_withdrawable_balance", {
      p_affiliate_id: user.id,
    });
    const withdrawable = Number(balanceRaw) || 0;

    if (withdrawable < amount + WITHDRAWAL_FEE) {
      return NextResponse.json(
        {
          error: `Insufficient balance. You need at least ₦${(amount + WITHDRAWAL_FEE).toLocaleString()} (including ₦${WITHDRAWAL_FEE} charge) but only have ₦${withdrawable.toLocaleString()} available.`,
        },
        { status: 400 },
      );
    }

    // Atomically re-check balance and insert via a DB-level guard (prevents the
    // double-submit race). The pre-check above stays for friendly messaging.
    const { data: withdrawal, error: insertError } = await admin
      .rpc("request_affiliate_withdrawal", {
        p_affiliate_id: user.id,
        p_amount: amount,
      })
      .single();

    if (insertError) {
      const msg = insertError.message || "";
      if (msg.includes("INSUFFICIENT_BALANCE")) {
        return NextResponse.json(
          { error: `Insufficient balance for this withdrawal. Your available balance may have changed — please refresh and try again.` },
          { status: 400 },
        );
      }
      if (msg.includes("INVALID_AMOUNT")) {
        return NextResponse.json({ error: "Invalid withdrawal amount" }, { status: 400 });
      }
      console.error("⚠ amplify: affiliate withdrawal insert failed:", insertError);
      return NextResponse.json({ error: "Failed to request withdrawal" }, { status: 500 });
    }

    if (user.email) {
      try {
        await sendWithdrawalRequestedEmail(user.email, amount);
      } catch (err) {
        console.error("⚠ amplify: affiliate withdrawal email failed (non-fatal):", err);
      }
    }

    return NextResponse.json({
      success: true,
      message: "Withdrawal request submitted successfully",
      withdrawal,
    });
  } catch (err) {
    console.error("⚠ amplify: affiliate withdrawals POST threw:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
