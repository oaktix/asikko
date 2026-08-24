import { NextResponse } from "next/server";
import { sendOtpEmail, allowRate, findAuthUserIdByEmail } from "@/lib/otp";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * Signup.
 *
 * The account is created through the ADMIN API with `email_confirm: false`,
 * which fires Supabase's native mailer for NOTHING — the verification email
 * is our own branded Resend delivery carrying an app-generated 6-digit code
 * (no magic link, no Supabase token whose length drifts). The client finishes
 * at /verify, whose confirmation flips `email_confirm` via the admin API.
 *
 * The `on_auth_user_created` trigger creates the profiles row from the same
 * metadata (role clamped there to user/vendor/professional).
 */
export async function POST(req: Request) {
  let body: {
    email?: string;
    password?: string;
    fullName?: string;
    phone?: string;
    role?: string;
    businessName?: string;
    businessBio?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const fullName = String(body.fullName ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const role = body.role === "vendor" ? "vendor" : "user";
  const businessName = String(body.businessName ?? "").trim();
  const businessBio = String(body.businessBio ?? "").trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
  }
  if (fullName.length < 2) {
    return NextResponse.json({ error: "Please enter your full name." }, { status: 400 });
  }
  if (role === "vendor" && businessName.length < 2) {
    return NextResponse.json({ error: "Please enter your business name." }, { status: 400 });
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  if (!allowRate(`signup|${email}|${ip}`, 6, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
  }

  // Existing account?
  const existingId = await findAuthUserIdByEmail(email);
  if (existingId) {
    const { data: existingUser } = await adminSupabase().auth.admin.getUserById(existingId);
    if (existingUser?.user?.email_confirmed_at) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please log in." },
        { status: 409 }
      );
    }
    // Unconfirmed leftover — help them finish verification instead of stranding them.
    const result = await sendOtpEmail({ email, purpose: "verify" });
    if (!result) {
      return NextResponse.json({ error: "Couldn't send the verification email. Please try again shortly." }, { status: 502 });
    }
    return NextResponse.json({ userId: existingId, signature: result.signature });
  }

  const { data: newUser, error: createError } = await adminSupabase().auth.admin.createUser({
    email,
    password,
    email_confirm: false,
    user_metadata: {
      full_name: fullName,
      role,
      ...(phone ? { phone } : {}),
      ...(role === "vendor" && businessName
        ? { vendor_details: { business_name: businessName, bio: businessBio, verified: true } }
        : {}),
    },
  });

  if (createError || !newUser?.user) {
    console.error("signup createUser failed:", createError?.message);
    return NextResponse.json(
      { error: createError?.message ?? "Couldn't create your account right now. Please try again." },
      { status: 400 }
    );
  }

  const result = await sendOtpEmail({ email, purpose: "verify" });
  if (!result) {
    // Roll the half-created account back so the user can retry cleanly.
    await adminSupabase().auth.admin.deleteUser(newUser.user.id);
    console.error("signup OTP delivery failed, user rolled back:", email);
    return NextResponse.json(
      { error: "Couldn't send the verification email. Please try again shortly." },
      { status: 502 }
    );
  }

  return NextResponse.json({ userId: newUser.user.id, signature: result.signature });
}
