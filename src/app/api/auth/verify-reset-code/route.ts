import { NextResponse } from "next/server";
import { verifyOtpSignature, allowRate } from "@/lib/otp";

/**
 * Step 2 of forgot-password: check the 6-digit code the user typed against the
 * HMAC signature issued by /api/auth/send-reset-code. Stateless — no DB.
 */
export async function POST(req: Request) {
  let body: { email?: string; code?: string; signature?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const code = String(body.code ?? "").trim();
  const signature = String(body.signature ?? "");

  if (!email || !code || !signature) {
    return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
  }

  // Brute-force guard: a signature holder only gets a handful of guesses per
  // window for each 6-digit code.
  if (!allowRate(`verify-reset|${signature}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many attempts. Request a fresh code and try again." },
      { status: 429 }
    );
  }

  if (!/^\d{6}$/.test(code) || !verifyOtpSignature(email, code, signature, "reset")) {
    return NextResponse.json({ error: "That code is invalid or has expired. Request a new one." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
