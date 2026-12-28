import { NextResponse } from "next/server";
import { verifyOtpSignature, allowRate, findAuthUserIdByEmail } from "@/lib/otp";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Verify a 6-digit signup code and confirm the account's email via the admin
 * API. Stateless: the code is checked against the HMAC signature issued by
 * /api/auth/send-otp — no Supabase native token involved.
 */
export async function POST(req: Request) {
  try {
    const { email: rawEmail, otp, signature } = await req.json();
    const email = String(rawEmail ?? "").trim().toLowerCase();

    if (!email || !otp || !signature) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (!allowRate(`verify-otp|${signature}`, 10, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many attempts. Request a fresh code." }, { status: 429 });
    }

    // Verify the HMAC signature
    if (!/^\d{6}$/.test(String(otp)) || !verifyOtpSignature(email, String(otp), String(signature), "verify")) {
      return NextResponse.json({ error: "Invalid or expired code" }, { status: 400 });
    }

    // Always resolve from the proven email. A caller-supplied id would let anyone
    // confirm somebody else's account with a code sent to their own inbox.
    const resolvedUserId = await findAuthUserIdByEmail(email);
    if (!resolvedUserId) {
      return NextResponse.json({ error: "Invalid or expired code" }, { status: 400 });
    }

    // Confirm the user's email via Supabase Admin
    const { error: confirmError } = await adminSupabase().auth.admin.updateUserById(resolvedUserId, {
      email_confirm: true,
      user_metadata: { otp_verified: true },
    });

    if (confirmError) {
      console.error("Confirm user error:", confirmError);
      return NextResponse.json({ error: "Failed to confirm email" }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("verify-otp error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
