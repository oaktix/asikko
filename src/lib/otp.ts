import crypto from "crypto";
import { sendEmail } from "@/lib/email";
import { adminSupabase } from "@/lib/supabase/admin";

/**
 * App-owned email OTP.
 *
 * Codes are generated (and always 6 digits) on our side and delivered through
 * Resend — we never depend on Supabase's native mailer tokens, whose length
 * changed server-side, and no magic-link fallback exists anywhere.
 *
 * Delivery is stateless: the OTP is HMAC-signed (email + code + 10-min time
 * bucket) and the signature is handed to the client; verification recomputes
 * it server-side. No DB table required.
 */

const BUCKET_MS = 600000; // 10-minute windows

/** Never fall back to a known value: anyone could then forge reset codes. */
function otpSecret(): string {
  const secret = process.env.OTP_SECRET;
  if (!secret) throw new Error("OTP_SECRET is not set.");
  return secret;
}

export function generateOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/** A code is bound to its purpose: a signup code can never reset a password. */
export type OtpPurpose = "verify" | "reset";

export function signOtp(email: string, otp: string, purpose: OtpPurpose): string {
  return signOtpWithBucket(email, otp, purpose, Math.floor(Date.now() / BUCKET_MS));
}

/** Valid for the current or immediately previous 10-minute window. */
export function verifyOtpSignature(
  email: string,
  otp: string,
  signature: string,
  purpose: OtpPurpose,
): boolean {
  const now = Math.floor(Date.now() / BUCKET_MS);
  const signatureBuf = Buffer.from(signature);
  for (const bucket of [now, now - 1]) {
    const expected = Buffer.from(signOtpWithBucket(email, otp, purpose, bucket));
    if (expected.length === signatureBuf.length && crypto.timingSafeEqual(expected, signatureBuf)) {
      return true;
    }
  }
  return false;
}

function signOtpWithBucket(email: string, otp: string, purpose: OtpPurpose, bucket: number): string {
  return crypto
    .createHmac("sha256", otpSecret())
    .update(`${purpose}:${email}:${otp}:${bucket}`)
    .digest("hex");
}

function buildOtpEmailHtml(otp: string, purpose: "verify" | "reset"): string {
  const heading = purpose === "reset" ? "Reset your password" : "Verify your email address";
  const blurb =
    purpose === "reset"
      ? `No stress — it happens. Enter the code below to pick a new password. It expires in <strong>10 minutes</strong>.`
      : `Welcome to ASIKKO! Enter the code below to confirm your email address and activate your account. This code expires in <strong>10 minutes</strong>.`;
  const codeLabel = purpose === "reset" ? "Your reset code" : "Your verification code";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${heading}</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8;padding:48px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:520px;background:#F5F0E8;border-radius:20px;border:1px solid #7A7570;box-shadow:0 4px 24px rgba(0,0,0,0.05);overflow:hidden;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#FF3D1F 0%,#E02C10 100%);padding:32px 40px;text-align:center;">
              <table cellpadding="0" cellspacing="0" style="margin:0 auto 10px;">
                <tr>
                  <td style="background:rgba(255,255,255,0.12);border-radius:12px;padding:10px 14px;">
                    <span style="font-size:24px;">🎟️</span>
                  </td>
                </tr>
              </table>
              <div style="margin-top:10px;">
                <span style="font-size:28px;font-weight:800;letter-spacing:-0.5px;">
                  <span style="color:#F5F0E8;">ASI</span><span style="color:#F0C040;">KK</span><span style="color:#F5F0E8;">O</span>
                </span>
              </div>
              <p style="color:rgba(255,255,255,0.75);font-size:13px;margin:4px 0 0;letter-spacing:0.5px;">Africa's Event Operating System</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              <h1 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 8px;">${heading}</h1>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 28px;">
                ${blurb}
              </p>

              <!-- Code Block -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <div style="background:#F5F0E8;border:2px dashed #FF3D1F;border-radius:16px;padding:28px 24px;text-align:center;">
                      <p style="margin:0 0 8px;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:2px;text-transform:uppercase;">${codeLabel}</p>
                      <div style="font-size:44px;font-weight:800;letter-spacing:12px;color:#FF3D1F;font-family:'Courier New',monospace;padding-left:12px;">${otp}</div>
                    </div>
                  </td>
                </tr>
              </table>

              <p style="font-size:13px;color:#A89F8F;line-height:1.6;margin:24px 0 0;text-align:center;">
                Enter this code on the ASIKKO website.<br/>
                Did not request this? You can safely ignore this email.
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <div style="height:1px;background:#7A7570;"></div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px;text-align:center;">
              <p style="font-size:12px;color:#C9C1B4;margin:0 0 4px;">
                Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Nigeria's Favourite Ticketing Platform
              </p>
              <p style="font-size:11px;color:#7A7570;margin:0;">hello@asikko.com</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Generate a fresh 6-digit code, email it via Resend, and return it with its
 * signature. Returns null when delivery fails.
 */
export async function sendOtpEmail(opts: {
  email: string;
  purpose?: "verify" | "reset";
}): Promise<{ otp: string; signature: string } | null> {
  const email = opts.email.trim().toLowerCase();
  const purpose = opts.purpose ?? "verify";

  const otp = generateOtp();
  const sent = await sendEmail(
    email,
    `${otp} is your ASIKKO ${purpose === "reset" ? "password reset" : "verification"} code`,
    buildOtpEmailHtml(otp, purpose)
  );
  if (!sent) return null;

  return { otp, signature: signOtp(email, otp, purpose) };
}

/** Simple in-memory sliding-window limiter shared by the auth routes (with heap pruning). */
const hits = new Map<string, number[]>();

export function allowRate(key: string, maxHits: number, windowMs: number): boolean {
  const now = Date.now();

  // Prune dead keys periodically to prevent serverless heap bloating
  if (hits.size > 1000) {
    for (const [k, timestamps] of hits.entries()) {
      const active = timestamps.filter((t) => now - t < windowMs);
      if (active.length === 0) hits.delete(k);
      else hits.set(k, active);
    }
  }

  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= maxHits) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

/**
 * Resolve an auth user id by email via indexed profiles query with admin auth fallback.
 */
export async function findAuthUserIdByEmail(email: string): Promise<string | null> {
  const target = email.trim().toLowerCase();

  // 1. Fast indexed lookup on public.profiles (2ms)
  try {
    const { data: profile } = await adminSupabase()
      .from("profiles")
      .select("id")
      .eq("email", target)
      .maybeSingle();

    if (profile?.id) return profile.id;
  } catch {
    // column may still be backfilling, proceed to auth fallback
  }

  // 2. Admin API fallback
  const perPage = 200;
  try {
    for (let page = 1; page <= 25; page++) {
      const { data, error } = await adminSupabase().auth.admin.listUsers({ page, perPage });
      if (error || !data?.users?.length) return null;
      const found = data.users.find((u) => u.email?.toLowerCase() === target);
      if (found) return found.id;
      if (data.users.length < perPage) return null;
    }
  } catch (err) {
    console.error("findAuthUserIdByEmail failed:", err);
  }
  return null;
}
