/**
 * Holder-initiated ticket transfers (issue #8) — shared helpers.
 *
 * Covers: guest-account resolution for transfer recipients (mirrors the
 * webhook's auto-create approach), the accept token URL, and the two transfer
 * emails (recipient invite + both-party confirmation). All email helpers are
 * fully defensive and never throw — they reuse `registrationShell` for layout
 * so they degrade gracefully when RESEND_API_KEY is absent.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail, registrationShell } from "@/lib/email";
import { sendOtpEmail } from "@/lib/otp";
import { resolveGuestAccount } from "@/lib/admin/users";

const PRIMARY = "#FF3D1F";
const SECONDARY = "#7A7570";
const WHITE = "#F5F0E8";
const TEXT = "#111111";
const SUCCESS = "#3D6B4A";
const ALERT = "#E02C10";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";

/** Build the recipient accept link for a transfer token. */
export function transferAcceptUrl(token: string): string {
  return `${SITE_URL}/tickets/transfer/accept?token=${encodeURIComponent(token)}`;
}

export interface ResolvedRecipient {
  /** The recipient's profile / auth user id. */
  id: string;
  /** Lower-cased email. */
  email: string;
  /** Login credentials when the account was just created (else null). */
  credentials: { email: string; password: string } | null;
}

/**
 * Resolve (or auto-create) the profile/auth user for a transfer recipient by
 * email. Delegates to the shared, pagination-safe `resolveGuestAccount`
 * helper (auth users are matched through auth.users — profiles has NO email
 * column) and guarantees a profiles row exists before returning.
 *
 * Returns the resolved id (or null if every path failed) plus, when a brand-new
 * account was created, the temp credentials so the caller can surface them in
 * the confirmation email.
 *
 * @param admin  A service-role Supabase client (bypasses RLS).
 */
export async function resolveOrCreateRecipient(
  admin: SupabaseClient,
  rawEmail: string,
  name?: string | null,
): Promise<ResolvedRecipient | null> {
  const email = rawEmail.trim().toLowerCase();
  const fullName = (name && name.trim()) || "ASIKKO Guest";

  const account = await resolveGuestAccount(admin as never, { email, fullName });

  // Freshly created account → send the signup OTP so the recipient can
  // confirm + log in later. Our own branded 6-digit code via Resend — no
  // Supabase mailer token, no magic link.
  if (account.generatedPassword) {
    await sendOtpEmail({ email }).catch(() => null);
    return {
      id: account.userId!,
      email,
      credentials: { email, password: account.generatedPassword },
    };
  }

  if (account.userId) {
    return { id: account.userId, email, credentials: null };
  }
  return null;
}

/** ------------------------------------------------------------------ */
/** Recipient invite — "someone wants to send you their ticket".         */
/** ------------------------------------------------------------------ */
export async function sendTransferInviteEmail(opts: {
  to?: string | null;
  toName?: string | null;
  fromName?: string | null;
  eventTitle: string;
  eventDate?: string | null;
  eventVenue?: string | null;
  token: string;
}): Promise<void> {
  try {
    const { to, toName, fromName, eventTitle, eventDate, eventVenue, token } = opts;
    if (!to) return;

    const greetingName = toName && toName.trim() ? toName.trim() : "there";
    const sender = fromName && fromName.trim() ? fromName.trim() : "An ASIKKO ticket holder";
    const acceptUrl = transferAcceptUrl(token);

    const eventMetaRows = `
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Event:</strong> ${eventTitle}</td></tr>
        ${eventDate ? `<tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Date:</strong> ${eventDate}</td></tr>` : ""}
        ${eventVenue ? `<tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Venue:</strong> ${eventVenue}</td></tr>` : ""}`;

    const body = `
      <h2 style="font-size:22px; font-weight:700; color:#111111; margin:0 0 8px 0;">A ticket's coming your way, ${greetingName}! 🎟️</h2>
      <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
        <strong style="color:#111111;">${sender}</strong> wants to transfer their ticket for
        <strong style="color:#111111;">${eventTitle}</strong> to you. Accept it below and it's yours —
        QR code and all.
      </p>

      <div style="background:#F5F0E8; border:1px solid #7A7570; border-radius:16px; padding:20px; margin-bottom:28px;">
        <table width="100%" cellpadding="0" cellspacing="0">
          ${eventMetaRows}
        </table>
      </div>

      <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;">
        <tr><td align="center">
          <a href="${acceptUrl}" style="display:inline-block; padding:14px 32px; background:linear-gradient(135deg,#FF3D1F,#E02C10); color:#F5F0E8; font-size:15px; font-weight:700; text-decoration:none; border-radius:12px; letter-spacing:0.3px;">
            Review &amp; accept your ticket →
          </a>
        </td></tr>
      </table>

      <p style="font-size:12px; color:#7A7570; line-height:1.6; margin:20px 0 0; text-align:center;">
        Not expecting this? You can safely ignore this email — nothing changes until you accept.
      </p>`;

    await sendEmail(
      to,
      `${sender} is sending you a ticket to ${eventTitle}`,
      registrationShell({
        emoji: "🎟️",
        tagline: "Ticket Transfer",
        title: "A Ticket For You",
        bodyHtml: body,
      }),
    );
  } catch (err) {
    console.error("sendTransferInviteEmail failed (non-fatal):", err);
  }
}

/** ------------------------------------------------------------------ */
/** Sender confirmation — "your ticket has been transferred".            */
/** ------------------------------------------------------------------ */
export async function sendTransferSenderConfirmationEmail(opts: {
  to?: string | null;
  fromName?: string | null;
  toName?: string | null;
  toEmail: string;
  eventTitle: string;
}): Promise<void> {
  try {
    const { to, fromName, toName, toEmail, eventTitle } = opts;
    if (!to) return;

    const greetingName = fromName && fromName.trim() ? fromName.trim() : "there";
    const recipientLabel = toName && toName.trim() ? `${toName.trim()} (${toEmail})` : toEmail;

    const body = `
      <h2 style="font-size:22px; font-weight:700; color:#111111; margin:0 0 8px 0;">Transfer complete, ${greetingName}. ✅</h2>
      <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 24px 0;">
        Your ticket for <strong style="color:#111111;">${eventTitle}</strong> is now with
        <strong style="color:#111111;">${recipientLabel}</strong>. They've got the QR code — you're all set.
      </p>
      <div style="background:#F5F0E8; border:1px solid #7A7570; border-radius:14px; padding:18px 22px;">
        <p style="margin:0; font-size:13px; color:#3D6B4A; font-weight:700;">🎟️ Ownership moved</p>
        <p style="margin:8px 0 0; font-size:13px; color:#7A7570; line-height:1.6;">
          This ticket no longer appears under your account. If this wasn't you, contact
          <a href="mailto:hello@asikko.com" style="color:#E02C10; text-decoration:none; font-weight:600;">hello@asikko.com</a> right away.
        </p>
      </div>`;

    await sendEmail(
      to,
      `Your ticket for ${eventTitle} was transferred`,
      registrationShell({
        emoji: "✅",
        tagline: "Ticket Transfer",
        title: "Transfer Complete",
        bodyHtml: body,
      }),
    );
  } catch (err) {
    console.error("sendTransferSenderConfirmationEmail failed (non-fatal):", err);
  }
}
