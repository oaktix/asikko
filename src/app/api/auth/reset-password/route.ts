import { NextResponse } from "next/server";
import { verifyOtpSignature, allowRate, findAuthUserIdByEmail } from "@/lib/otp";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Final step of forgot-password: apply the new password.
 *
 * The 6-digit code is re-checked against the HMAC signature (same stateless
 * scheme as /api/auth/send-reset-code), then the password is updated via the
 * admin API — no Supabase recovery session or magic link involved. The email
 * is confirmed in the same stroke since inbox ownership was just proven.
 */
export async function POST(req: Request) {
  let body: { email?: string; code?: string; signature?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const code = String(body.code ?? "").trim();
  const signature = String(body.signature ?? "");
  const password = String(body.password ?? "");

  if (!email || !code || !signature || !password) {
    return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
  }

  if (!allowRate(`reset-password|${signature}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many attempts. Request a fresh code and try again." },
      { status: 429 }
    );
  }

  if (!/^\d{6}$/.test(code) || !verifyOtpSignature(email, code, signature, "reset")) {
    return NextResponse.json({ error: "That code is invalid or has expired. Start the flow again." }, { status: 400 });
  }

  const userId = await findAuthUserIdByEmail(email);
  if (!userId) {
    // Neutral — don't leak whether the account exists to direct API calls.
    return NextResponse.json({ error: "That code is invalid or has expired. Start the flow again." }, { status: 400 });
  }

  const { error: updateError } = await adminSupabase().auth.admin.updateUserById(userId, {
    password,
    email_confirm: true,
  });

  if (updateError) {
    console.error("reset-password update failed:", updateError.message);
    return NextResponse.json({ error: "Couldn't update the password right now. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
