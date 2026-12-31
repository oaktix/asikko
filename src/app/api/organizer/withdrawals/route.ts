import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { sendWithdrawalRequestedEmail } from "@/lib/email";
import { getOrganizerBalance } from "@/lib/organizer/balance";

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    
    // 1. Authenticate user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Parse body
    const body = await req.json();
    const amount = Number(body.amount);
    
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json({ error: "Invalid withdrawal amount" }, { status: 400 });
    }

    // 3. Fetch profile and verify bank details are present
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    if (profile.vendor_details?.kyc?.status !== "approved") {
      return NextResponse.json(
        { error: "Please complete identity verification (KYC) before withdrawing." },
        { status: 403 },
      );
    }

    const payoutAccount = profile.vendor_details?.payout_account_number;
    if (!payoutAccount) {
      return NextResponse.json({ error: "Please link your payout bank method first." }, { status: 400 });
    }

    // 4. Verify the available balance is sufficient
    const { available: availableBalance } = await getOrganizerBalance(user.id);
    if (availableBalance < amount + 50) {
      return NextResponse.json({ 
        error: `Insufficient balance. You need at least ₦${(amount + 50).toLocaleString()} (including ₦50 charge) but only have ₦${availableBalance.toLocaleString()} available.` 
      }, { status: 400 });
    }

    // 5. Atomically re-check balance and insert via a DB-level guard (prevents
    //    the double-submit race where two concurrent requests both pass the
    //    balance check above and both insert).
    const admin = createAdminSupabase(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      getSupabaseSecretKey()
    );

    const { data: withdrawal, error: insertError } = await admin
      .rpc("request_organizer_withdrawal", {
        p_vendor_id: user.id,
        p_amount: amount,
      })
      .single();

    if (insertError) {
      const msg = insertError.message || "";
      if (msg.includes("INSUFFICIENT_BALANCE")) {
        return NextResponse.json(
          { error: "Insufficient balance for this withdrawal. Your available balance may have changed — please refresh and try again." },
          { status: 400 }
        );
      }
      if (msg.includes("INVALID_AMOUNT")) {
        return NextResponse.json({ error: "Invalid withdrawal amount" }, { status: 400 });
      }
      console.error("Failed to insert withdrawal request:", insertError);
      return NextResponse.json({ error: "Failed to request withdrawal" }, { status: 500 });
    }

    await sendWithdrawalRequestedEmail(user.email!, amount);

    return NextResponse.json({
      success: true,
      message: "Withdrawal request submitted successfully",
      withdrawal
    });

  } catch (err: unknown) {
    console.error(err);
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
