import { NextResponse } from "next/server";
import { EMAIL_RE } from "@/lib/checkout/quote";

/**
 * Accept guest details. Deliberately doesn't reveal whether the email already has
 * an account; the account is resolved or created when the ticket is issued.
 */
export async function POST(req: Request) {
  try {
    const { email, fullName } = await req.json();
    const cleanEmail = String(email ?? "").trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail) || !String(fullName ?? "").trim()) {
      return NextResponse.json({ error: "Enter your full name and a valid email." }, { status: 400 });
    }
    return NextResponse.json({ user: { id: "guest_pending", email: cleanEmail } });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
