import { NextResponse } from "next/server";
import { sendOtpEmail, allowRate } from "@/lib/otp";

export async function POST(req: Request) {
  try {
    const { email: rawEmail } = await req.json();
    const email = String(rawEmail ?? "").trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      "unknown";
    if (!allowRate(`${email}|${ip}`, 6, 15 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
    }

    // Always a freshly minted 6-digit code, delivered through Resend.
    const result = await sendOtpEmail({ email, purpose: "verify" });
    if (!result) {
      console.error("Resend send-otp delivery failed");
      return NextResponse.json({ error: "Failed to send email" }, { status: 500 });
    }

    // Return signature so client can verify later (stateless - no DB needed)
    return NextResponse.json({ signature: result.signature });
  } catch (err: unknown) {
    console.error("send-otp error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
