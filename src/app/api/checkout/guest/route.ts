import { NextResponse } from "next/server";
import { findUserIdByEmail } from "@/lib/admin/users";

export async function POST(req: Request) {
  try {
    const { email, fullName } = await req.json();

    if (!email || !fullName) {
      return NextResponse.json({ error: "Email and Full Name are required" }, { status: 400 });
    }

    // profiles has NO email column — match accounts through auth.users
    // (paginated), not the profiles table.
    const existingId = await findUserIdByEmail(String(email));

    const user = existingId
      ? { id: existingId, email: String(email).toLowerCase() }
      // It's a new guest! Return a pending status so the Transactpay payment webhook
      // securely handles account creation, secure temporary password generation, and auto-email delivery.
      : { id: "guest_pending", email: String(email).toLowerCase() };

    return NextResponse.json({ user });
  } catch (err: unknown) {
    console.error("Guest checkout API error:", err);
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
