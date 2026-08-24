import { NextResponse } from "next/server";
import { sendOtpEmail, allowRate } from "@/lib/otp";

/**
 * Forgot-password code delivery.
 *
 * The reset code is minted on OUR side (always 6 digits) and delivered through
 * Resend — no Supabase-generated token (whose length changed server-side) and
 * no magic-link fallback. The client verifies it against
 * /api/auth/verify-reset-code, then /api/auth/reset-password applies the new
 * password via the admin API.
 */

export async function POST(req: Request) {
  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  if (!allowRate(`${email}|${ip}`, 6, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  const result = await sendOtpEmail({ email, purpose: "reset" });
  if (!result) {
    console.error("send-reset-code delivery failed");
    return NextResponse.json(
      { error: "Couldn't send the reset email right now. Please try again shortly." },
      { status: 502 }
    );
  }

  // Signature lets the client prove knowledge of the code without a session.
  return NextResponse.json({ signature: result.signature });
}
