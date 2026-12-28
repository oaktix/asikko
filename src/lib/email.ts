import { Resend } from 'resend';
import { SOCIAL_LINKS } from '@/lib/social';

// Initialise Resend client – validate API key up-front so we fail fast
// rather than silently sending to a placeholder that will error at API time.
const resendApiKey = process.env.RESEND_API_KEY;
if (!resendApiKey) {
  console.error(
    '⚠️ RESEND_API_KEY is not set – email sending is disabled. ' +
    'Set RESEND_API_KEY in .env.local to enable transactional emails.'
  );
}
const resend = resendApiKey ? new Resend(resendApiKey) : {} as any;

// Email sender configuration
// - General emails (inquiries, KYC, withdrawal, admin alerts): hello@asikko.com
// - Ticket delivery emails: tickets@asikko.com
// - Alert emails (reminders, expiry, admin alerts): alerts@asikko.com
// - Admin alert deliveries: routed to asikkotickets@gmail.com
const FROM_EMAIL = process.env.FROM_EMAIL || 'hello@asikko.com';
const TICKETS_EMAIL = process.env.TICKETS_EMAIL || 'tickets@asikko.com';
const ALERTS_EMAIL = process.env.ALERTS_EMAIL || 'alerts@asikko.com';
const ADMIN_ALERT_RECIPIENT = 'asikkotickets@gmail.com';

export { TICKETS_EMAIL, ALERTS_EMAIL, ADMIN_ALERT_RECIPIENT };

// Waving KKo mascot (animated GIF in /public). Absolute URL required for email.
const KKO_WAVE_URL = `${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://asikko.com'}/kko-wave.gif`;

export interface EmailAttachment {
  filename: string;
  content: string;   // base64-encoded file content
  content_type: string;
  content_id?: string; // set this to embed inline via CID (for images in body)
}

/**
 * Send an email via Resend.
 * Returns `true` when the email was accepted by Resend, otherwise `false`.
 * Any unexpected error will be logged and the caller can decide how to handle it.
 */
export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  attachments?: EmailAttachment[],
  opts?: { from?: string },
): Promise<boolean> {
  // If the Resend client is unavailable (no API key), fail fast instead of
  // hitting a placeholder that will error at API time.
  if (!resend || !(resend as any).emails?.send) {
    console.error('⚠️ Email sending skipped: Resend API client not initialised (missing RESEND_API_KEY)');
    return false;
  }

  try {
    // Forward any @asikko.com email to the corresponding @esteiwiloa.resend.app address
    const recipients = to.endsWith('@asikko.com')
      ? [to, `${to.split('@')[0]}@esteiwiloa.resend.app`]
      : to;

    const fromEmail = opts?.from ?? FROM_EMAIL;

    const result = await resend.emails.send({
      from: fromEmail,
      to: recipients,
      subject,
      html,
      attachments: attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.content, 'base64'),
        content_type: a.content_type,
        ...(a.content_id ? { content_id: a.content_id } : {}),
      })),
    });

    const { data, error: resendError } = result as any;
    if (resendError) {
      console.error('❌ Resend API error:', resendError);
      return false;
    }
    console.log('✅ Resend email sent', data);
    // Resend v6 returns { data: { id }, error } — success when data.id is truthy
    return Boolean(data?.id);
  } catch (error) {
    console.error('❌ Failed to send email via Resend:', error);
    return false;
  }
}

/** ------------------------------------------------------------------ */
/** Withdrawal‑related email helpers – they now propagate failures */
/** ------------------------------------------------------------------ */
/** ------------------------------------------------------------------ */
/** Professional inquiry notification                                   */
/** ------------------------------------------------------------------ */
export async function sendProfessionalInquiryEmail(opts: {
  to: string;
  professionalName: string;
  clientName: string;
  clientEmail: string;
  eventType?: string;
  eventDate?: string;
  message: string;
  dashboardUrl: string;
}) {
  const { to, professionalName, clientName, clientEmail, eventType, eventDate, message, dashboardUrl } = opts;

  const subject = `${clientName} wants to book you`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>New Inquiry – ASIKKO</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">New inquiry. First to reply usually wins the gig.</div>
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8;padding:48px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:520px;background:#F5F0E8;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,0.05);overflow:hidden;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0D0D0D 0%,#1A1A1A 100%);padding:32px 40px;text-align:center;">
              <table cellpadding="0" cellspacing="0" style="margin:0 auto 10px;">
                <tr>
                  <td style="background:rgba(255,255,255,0.12);border-radius:12px;padding:10px 14px;">
                    <span style="font-size:24px;">🎟️</span>
                  </td>
                </tr>
              </table>
              <div style="margin-top:10px;">
                <span style="font-size:28px;font-weight:800;letter-spacing:-0.5px;">
                  <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
                </span>
              </div>
              <p style="color:rgba(255,255,255,0.75);font-size:13px;margin:4px 0 0;letter-spacing:0.5px;">The right time for every event.</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              <h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">Someone wants you, ${professionalName}.</h1>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 28px;">
                ${clientName} just sent an inquiry — details below. The pros who reply within the hour book the most work. Don't sleep on it.
              </p>

              <!-- Details card -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;border-radius:14px;padding:24px;margin-bottom:24px;">
                <tr><td style="padding-bottom:12px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">From</p>
                  <p style="margin:4px 0 0;font-size:15px;font-weight:700;color:#1A1A1A;">${clientName}</p>
                  <p style="margin:2px 0 0;font-size:13px;color:#7A7570;">${clientEmail}</p>
                </td></tr>
                ${eventType ? `<tr><td style="padding-bottom:12px;border-top:1px solid #E0DAD0;padding-top:12px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Event Type</p>
                  <p style="margin:4px 0 0;font-size:14px;color:#1A1A1A;">${eventType}</p>
                </td></tr>` : ""}
                ${eventDate ? `<tr><td style="padding-bottom:12px;border-top:1px solid #E0DAD0;padding-top:12px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Event Date</p>
                  <p style="margin:4px 0 0;font-size:14px;color:#1A1A1A;">${new Date(eventDate).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
                </td></tr>` : ""}
                <tr><td style="border-top:1px solid #E0DAD0;padding-top:12px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Message</p>
                  <p style="margin:4px 0 0;font-size:14px;color:#1A1A1A;line-height:1.6;">${message}</p>
                </td></tr>
              </table>

              <!-- CTA -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <a href="${dashboardUrl}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#F5F0E8;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;letter-spacing:0.3px;">
                      Open the inquiry →
                    </a>
                  </td>
                </tr>
              </table>

              <p style="font-size:13px;color:#7A7570;line-height:1.6;margin:24px 0 0;text-align:center;">
                Reply promptly to improve your booking rate.
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <div style="height:1px;background:#E0DAD0;"></div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px;text-align:center;">
              <img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
              <p style="font-size:12px;color:#C9C1B4;margin:0 0 4px;">
                Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System
              </p>
              <p style="font-size:11px;color:#E0DAD0;margin:0;">hello@asikko.com</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    await sendEmail(to, subject, html);
  } catch (error) {
    console.error("⚠ Inquiry notification email failed:", error);
    // Non-blocking — do not interrupt the inquiry submission
  }
}

/** ------------------------------------------------------------------ */
/** Professional registration – admin alert                             */
/** ------------------------------------------------------------------ */
export async function sendProfessionalRegistrationAdminEmail(opts: {
  professionalName: string;
  category: string;
  city: string | null;
  state: string | null;
  applicantEmail: string;
  adminUrl: string;
}) {
  const { professionalName, category, city, state, applicantEmail, adminUrl } = opts;

  const subject = `Review needed: ${professionalName}`;
  const location = [city, state].filter(Boolean).join(', ') || 'Not specified';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>New Professional Registration – ASIKKO</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8;padding:48px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:520px;background:#F5F0E8;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,0.05);overflow:hidden;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0D0D0D 0%,#1A1A1A 100%);padding:32px 40px;text-align:center;">
              <table cellpadding="0" cellspacing="0" style="margin:0 auto 10px;">
                <tr>
                  <td style="background:rgba(255,255,255,0.12);border-radius:12px;padding:10px 14px;">
                    <span style="font-size:24px;">🎟️</span>
                  </td>
                </tr>
              </table>
              <div style="margin-top:10px;">
                <span style="font-size:28px;font-weight:800;letter-spacing:-0.5px;">
                  <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
                </span>
              </div>
              <p style="color:rgba(255,255,255,0.75);font-size:13px;margin:4px 0 0;letter-spacing:0.5px;">The right time for every event.</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              <h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">New profile to review.</h1>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 28px;">
                ${professionalName} applied to the directory — ${category}, ${location}. Give it a look and approve or send it back.
              </p>

              <!-- Details card -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;border-radius:14px;padding:24px;margin-bottom:24px;">
                <tr><td style="padding-bottom:12px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Professional Name</p>
                  <p style="margin:4px 0 0;font-size:15px;font-weight:700;color:#1A1A1A;">${professionalName}</p>
                </td></tr>
                <tr><td style="padding-bottom:12px;border-top:1px solid #E0DAD0;padding-top:12px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Category</p>
                  <p style="margin:4px 0 0;font-size:14px;color:#1A1A1A;">${category}</p>
                </td></tr>
                <tr><td style="padding-bottom:12px;border-top:1px solid #E0DAD0;padding-top:12px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Location</p>
                  <p style="margin:4px 0 0;font-size:14px;color:#1A1A1A;">${location}</p>
                </td></tr>
                <tr><td style="border-top:1px solid #E0DAD0;padding-top:12px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Applicant Email</p>
                  <p style="margin:4px 0 0;font-size:14px;color:#1A1A1A;">${applicantEmail}</p>
                </td></tr>
              </table>

              <!-- CTA -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <a href="${adminUrl}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#F5F0E8;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;letter-spacing:0.3px;">
                      Review profile →
                    </a>
                  </td>
                </tr>
              </table>

              <p style="font-size:13px;color:#7A7570;line-height:1.6;margin:24px 0 0;text-align:center;">
                This is an automated alert from ASIKKO.
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <div style="height:1px;background:#E0DAD0;"></div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px;text-align:center;">
              <img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
              <p style="font-size:12px;color:#C9C1B4;margin:0 0 4px;">
                Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System
              </p>
              <p style="font-size:11px;color:#E0DAD0;margin:0;">hello@asikko.com</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    await sendEmail(ADMIN_ALERT_RECIPIENT, subject, html, undefined, { from: ALERTS_EMAIL });
  } catch (error) {
    console.error('⚠ Professional registration admin email failed:', error);
    // Non-blocking — do not interrupt the registration flow
  }
}

/** ------------------------------------------------------------------ */
/** Professional registration – applicant confirmation                  */
/** ------------------------------------------------------------------ */
export async function sendProfessionalRegistrationConfirmationEmail(opts: {
  to: string;
  professionalName: string;
}) {
  const { to, professionalName } = opts;

  const subject = `We've got you, ${professionalName}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Application Received – ASIKKO</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">You're in the queue. 24–48 hours to live.</div>
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8;padding:48px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:520px;background:#F5F0E8;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,0.05);overflow:hidden;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0D0D0D 0%,#1A1A1A 100%);padding:32px 40px;text-align:center;">
              <table cellpadding="0" cellspacing="0" style="margin:0 auto 10px;">
                <tr>
                  <td style="background:rgba(255,255,255,0.12);border-radius:12px;padding:10px 14px;">
                    <span style="font-size:24px;">🎟️</span>
                  </td>
                </tr>
              </table>
              <div style="margin-top:10px;">
                <span style="font-size:28px;font-weight:800;letter-spacing:-0.5px;">
                  <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
                </span>
              </div>
              <p style="color:rgba(255,255,255,0.75);font-size:13px;margin:4px 0 0;letter-spacing:0.5px;">The right time for every event.</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              <h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">Profile's in. KKo's on it.</h1>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 28px;">
                Welcome to ASIKKO Professionals. Your profile is in review now — most go live within 24–48 hours. We'll email you the second yours does.
              </p>

              <!-- What happens next callout -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;border-radius:14px;border:2px dashed #B3D6BC;padding:24px;margin-bottom:24px;">
                <tr><td>
                  <p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#FF3D1F;">⏳ What happens next?</p>
                  <p style="margin:0;font-size:14px;color:#7A7570;line-height:1.6;">Sit tight. The right clients are coming.</p>
                </td></tr>
              </table>

              <p style="font-size:13px;color:#7A7570;line-height:1.6;margin:0;text-align:center;">
                Questions? Reply to this email or contact <a href="mailto:hello@asikko.com" style="color:#FF3D1F;text-decoration:none;font-weight:600;">hello@asikko.com</a>
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <div style="height:1px;background:#E0DAD0;"></div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px;text-align:center;">
              <img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
              <p style="font-size:12px;color:#C9C1B4;margin:0 0 4px;">
                Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System
              </p>
              <p style="font-size:11px;color:#E0DAD0;margin:0;">hello@asikko.com</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    await sendEmail(to, subject, html);
  } catch (error) {
    console.error('⚠ Professional registration confirmation email failed:', error);
    // Non-blocking — do not interrupt the registration flow
  }
}

/** ------------------------------------------------------------------ */
/** Professional registration – approval notification                   */
/** ------------------------------------------------------------------ */
export async function sendProfessionalApprovalEmail(opts: {
  to: string;
  professionalName: string;
  profileUrl: string;
}) {
  const { to, professionalName, profileUrl } = opts;

  const subject = `You're live, ${professionalName} 🎉`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>You're Approved – ASIKKO</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">You're in the directory. Clients can find you now.</div>
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8;padding:48px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:520px;background:#F5F0E8;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,0.05);overflow:hidden;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0D0D0D 0%,#1A1A1A 100%);padding:32px 40px;text-align:center;">
              <table cellpadding="0" cellspacing="0" style="margin:0 auto 10px;">
                <tr>
                  <td style="background:rgba(255,255,255,0.12);border-radius:12px;padding:10px 14px;">
                    <span style="font-size:24px;">🎟️</span>
                  </td>
                </tr>
              </table>
              <div style="margin-top:10px;">
                <span style="font-size:28px;font-weight:800;letter-spacing:-0.5px;">
                  <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
                </span>
              </div>
              <p style="color:rgba(255,255,255,0.75);font-size:13px;margin:4px 0 0;letter-spacing:0.5px;">The right time for every event.</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              <h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">You're in. Go get booked.</h1>
              <p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 28px;">
                Your profile is approved and live. Clients are already browsing — make yours the one they remember. Share your link everywhere.
              </p>

              <!-- CTA -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
                <tr>
                  <td align="center">
                    <a href="${profileUrl}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#F5F0E8;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;letter-spacing:0.3px;">
                      See your live profile →
                    </a>
                  </td>
                </tr>
              </table>

              <p style="font-size:13px;color:#7A7570;line-height:1.6;margin:0;text-align:center;">
                Share your profile link with clients to start getting bookings.
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <div style="height:1px;background:#E0DAD0;"></div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px;text-align:center;">
              <img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
              <p style="font-size:12px;color:#C9C1B4;margin:0 0 4px;">
                Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System
              </p>
              <p style="font-size:11px;color:#E0DAD0;margin:0;">hello@asikko.com</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    await sendEmail(to, subject, html);
  } catch (error) {
    console.error('⚠ Professional approval email failed:', error);
    // Non-blocking — do not interrupt the approval flow
  }
}

/** ------------------------------------------------------------------ */
/** Withdrawal‑related email helpers – they now propagate failures */
/** ------------------------------------------------------------------ */
export async function sendWithdrawalRequestedEmail(
  to: string,
  amount: number,
) {
  const subject = `₦${amount.toLocaleString()} — we're on it`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:520px;background:#fff;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,.05);overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#0D0D0D,#1A1A1A);padding:32px 40px;text-align:center;">
<div style="margin-bottom:8px;font-size:28px;font-weight:800;"><span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span></div>
<p style="color:rgba(255,255,255,.75);font-size:13px;margin:0;">The right time for every event.</p>
</td></tr>
<tr><td style="padding:40px 40px 32px;">
<h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 16px;">Your money's moving.</h1>
<p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 24px;">Got your request for <strong style="color:#1A1A1A;">₦${amount.toLocaleString()}</strong>. Processing now — expect it in your bank within 24 hours. We'll ping you when it's out the door.</p>
<div style="background:#F5F0E8;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
<p style="margin:0;font-size:13px;color:#FF3D1F;font-weight:700;">⏳ What happens next?</p>
<p style="margin:8px 0 0;font-size:13px;color:#7A7570;line-height:1.6;">Once processed, funds will be transferred to your linked bank account. You'll receive another email when your withdrawal is approved.</p>
</div>
</td></tr>
<tr><td style="padding:24px 40px;text-align:center;border-top:1px solid #E0DAD0;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<p style="font-size:11px;color:#E0DAD0;margin:0;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System<br/>hello@asikko.com</p>
</td></tr>
</table></td></tr></table></body></html>`;
  try {
    await sendEmail(to, subject, html);
  } catch (error) {
    console.error('⚠ Withdrawal request email failed:', error);
  }
  // Admin alert — withdrawal requests are part of the admin alert feed.
  try {
    const alertHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:520px;background:#fff;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,.05);overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#0D0D0D,#1A1A1A);padding:32px 40px;text-align:center;">
<div style="margin-bottom:8px;font-size:28px;font-weight:800;"><span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span></div>
<p style="color:rgba(255,255,255,.75);font-size:13px;margin:0;">The right time for every event.</p>
</td></tr>
<tr><td style="padding:40px 40px 32px;">
<h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">New withdrawal request.</h1>
<p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 24px;">An organizer requested a payout of <strong style="color:#1A1A1A;">₦${amount.toLocaleString()}</strong>. Review and process it in the admin dashboard.</p>
<div style="background:#F5F0E8;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
<p style="margin:0;font-size:13px;color:#FF3D1F;font-weight:700;">👤 Organizer</p>
<p style="margin:8px 0 0;font-size:13px;color:#7A7570;line-height:1.6;">${to}</p>
</div>
</td></tr>
<tr><td style="padding:24px 40px;text-align:center;border-top:1px solid #E0DAD0;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<p style="font-size:11px;color:#E0DAD0;margin:0;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System<br/>alerts@asikko.com</p>
</td></tr>
</table></td></tr></table></body></html>`;
    await sendEmail(ADMIN_ALERT_RECIPIENT, `Withdrawal requested: ₦${amount.toLocaleString()}`, alertHtml, undefined, { from: ALERTS_EMAIL });
  } catch (error) {
    console.error('⚠ Withdrawal admin alert email failed:', error);
  }
}

export async function sendWithdrawalStatusEmail(
  to: string,
  amount: number,
  status: 'approved' | 'rejected',
) {
  const isApproved = status === 'approved';
  const subject = isApproved
    ? `₦${amount.toLocaleString()} is on the way`
    : `About your ₦${amount.toLocaleString()} withdrawal`;
  const preheader = isApproved
    ? 'Sent. Lands in 1–2 business days.'
    : "We couldn't push this through — here's the fix.";
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${preheader}</div>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:520px;background:#fff;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,.05);overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#0D0D0D,#1A1A1A);padding:32px 40px;text-align:center;">
<div style="margin-bottom:8px;font-size:28px;font-weight:800;"><span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span></div>
<p style="color:rgba(255,255,255,.75);font-size:13px;margin:0;">The right time for every event.</p>
</td></tr>
<tr><td style="padding:40px 40px 32px;">
<h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 16px;">${isApproved ? 'Paid. ✅' : "Held — let's fix it."}</h1>
<p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 24px;">${isApproved
  ? `Your <strong style="color:#1A1A1A;">₦${amount.toLocaleString()}</strong> withdrawal is approved and moving. It hits your linked account in 1–2 business days.`
  : `We couldn't push your <strong style="color:#1A1A1A;">₦${amount.toLocaleString()}</strong> withdrawal through this time. Reply to this email — we'll tell you exactly why and how to clear it.`}</p>
${isApproved
  ? `<div style="background:#F5F0E8;border:1px solid #B3D6BC;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
<p style="margin:0;font-size:13px;color:#335A3E;font-weight:700;">💰 Funds on the way</p>
<p style="margin:8px 0 0;font-size:13px;color:#3D6B4A;line-height:1.6;">Your funds should appear in your linked bank account within 1–2 business days.</p>
</div>`
  : `<div style="background:#FFF3F0;border:1px solid #FFC4B8;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
<p style="margin:0;font-size:13px;color:#E02C10;font-weight:700;">❌ Request Not Approved</p>
<p style="margin:8px 0 0;font-size:13px;color:#E02C10;line-height:1.6;">Please contact support at hello@asikko.com for assistance or to resubmit your request.</p>
</div>`}
</td></tr>
<tr><td style="padding:24px 40px;text-align:center;border-top:1px solid #E0DAD0;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<p style="font-size:11px;color:#E0DAD0;margin:0;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System<br/>hello@asikko.com</p>
</td></tr>
</table></td></tr></table></body></html>`;
  try {
    await sendEmail(to, subject, html);
  } catch (error) {
    console.error('⚠ Withdrawal status email failed:', error);
  }
}

/** ------------------------------------------------------------------ */
/** Admin email campaign — sends a branded message to a single recipient */
/** ------------------------------------------------------------------ */
export async function sendCampaignEmail(opts: {
  to: string;
  recipientName: string;
  subject: string;
  bodyHtml: string;
  trackingPixelUrl?: string;
  attachments?: EmailAttachment[];
}) {
  const { to, recipientName, subject, bodyHtml, trackingPixelUrl, attachments } = opts;
  const replySubject = encodeURIComponent(`Re: ${subject}`);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://asikko.com';
  const logoUrl = `${siteUrl}/logo-light.png`; /* ivory wordmark for dark email header */

  // Inline images: CID-based embeds that appear in the body section
  const inlineImages = attachments?.filter((a) => !!a.content_id) ?? [];
  const inlineImagesHtml = inlineImages.length > 0
    ? `<div style="margin:20px 0 0;">${inlineImages.map((img) =>
        `<img src="cid:${img.content_id}" alt="${img.filename}"
              style="max-width:100%;border-radius:10px;display:block;margin-bottom:12px;" />`
      ).join('')}</div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background-color:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:560px;background:#F5F0E8;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,0.06);overflow:hidden;">

<!-- Header — real ASIKKO logo -->
<tr><td style="background:linear-gradient(135deg,#0D0D0D 0%,#1A1A1A 100%);padding:28px 40px 24px;text-align:center;">
<a href="${siteUrl}" style="display:inline-block;">
  <img src="${logoUrl}" alt="ASIKKO"
       style="height:40px;width:auto;display:block;margin:0 auto;"
       onerror="this.style.display='none';document.getElementById('asikko-logo-text').style.display='block';" />
  <span id="asikko-logo-text" style="display:none;font-size:28px;font-weight:800;letter-spacing:-0.5px;">
    <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
  </span>
</a>
<p style="color:rgba(255,255,255,0.70);font-size:12px;margin:10px 0 0;letter-spacing:0.5px;">The right time for every event.</p>
</td></tr>

<!-- Subject banner -->
<tr><td style="background:#F5F0E8;border-bottom:1px solid #E0DAD0;padding:16px 40px;">
<p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;text-transform:uppercase;letter-spacing:1.5px;">From ASIKKO</p>
<h1 style="margin:4px 0 0;font-size:18px;font-weight:700;color:#1A1A1A;">${subject}</h1>
</td></tr>

<!-- Body -->
<tr><td style="padding:36px 40px 28px;">
<p style="font-size:14px;color:#7A7570;margin:0 0 20px;">Hey <strong style="color:#1A1A1A;">${recipientName}</strong>,</p>
<div style="font-size:14px;color:#333;line-height:1.75;margin:0 0 4px;">${bodyHtml}</div>
${inlineImagesHtml}

<!-- Reply CTA -->
<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;">
<tr><td align="center">
<a href="mailto:hello@asikko.com?subject=${replySubject}"
   style="display:inline-block;padding:13px 30px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#F5F0E8;font-size:14px;font-weight:700;text-decoration:none;border-radius:12px;letter-spacing:0.3px;">
  💬 Write back
</a>
</td></tr>
</table>
<p style="font-size:12px;color:#7A7570;text-align:center;margin:20px 0 0;">Hit the button — a real person reads every reply.</p>
</td></tr>

<!-- Divider -->
<tr><td style="padding:0 40px;"><div style="height:1px;background:#E0DAD0;"></div></td></tr>

<!-- Footer -->
<tr><td style="padding:24px 40px;text-align:center;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<img src="${logoUrl}" alt="ASIKKO" style="height:24px;width:auto;display:block;margin:0 auto 10px;"
     onerror="this.style.display='none';" />
<p style="font-size:12px;color:#C9C1B4;margin:0 0 4px;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System</p>
<p style="font-size:11px;color:#E0DAD0;margin:0;">hello@asikko.com</p>
</td></tr>

</table>
</td></tr>
</table>
${trackingPixelUrl ? `<!-- Open tracking pixel --><img src="${trackingPixelUrl}" width="1" height="1" style="display:none;border:0;outline:0;" alt="" />` : ''}
</body>
</html>`;

  return sendEmail(to, subject, html, attachments);
}

/** ------------------------------------------------------------------ */
/** KYC submission — admin notification                                  */
/** ------------------------------------------------------------------ */
export async function sendKYCSubmittedAdminEmail(opts: {
  organizerName: string;
  organizerEmail: string;
  documentType: string;
  adminUrl: string;
}) {
  const { organizerName, organizerEmail, documentType, adminUrl } = opts;
  const subject = `KYC to review: ${organizerName}`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:520px;background:#fff;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,.05);overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#0D0D0D,#1A1A1A);padding:32px 40px;text-align:center;">
<div style="margin-bottom:8px;font-size:28px;font-weight:800;"><span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span></div>
<p style="color:rgba(255,255,255,.75);font-size:13px;margin:0;">The right time for every event.</p>
</td></tr>
<tr><td style="padding:40px 40px 32px;">
<h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">New ID to verify.</h1>
<p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 28px;">${organizerName} submitted a ${documentType}. Check it and clear them to withdraw.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;border-radius:14px;padding:24px;margin-bottom:24px;">
<tr><td style="padding-bottom:12px;">
<p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Organizer</p>
<p style="margin:4px 0 0;font-size:15px;font-weight:700;color:#1A1A1A;">${organizerName}</p>
<p style="margin:2px 0 0;font-size:13px;color:#7A7570;">${organizerEmail}</p>
</td></tr>
<tr><td style="border-top:1px solid #E0DAD0;padding-top:12px;">
<p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Document Type</p>
<p style="margin:4px 0 0;font-size:14px;color:#1A1A1A;">${documentType}</p>
</td></tr>
</table>
<table width="100%" cellpadding="0" cellspacing="0">
<tr><td align="center">
<a href="${adminUrl}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#fff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;">Review KYC →</a>
</td></tr>
</table>
</td></tr>
<tr><td style="padding:24px 40px;text-align:center;border-top:1px solid #E0DAD0;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<p style="font-size:11px;color:#E0DAD0;margin:0;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System<br/>hello@asikko.com</p>
</td></tr>
</table></td></tr></table></body></html>`;
  try {
    await sendEmail(ADMIN_ALERT_RECIPIENT, subject, html, undefined, { from: ALERTS_EMAIL });
  } catch (error) {
    console.error('⚠ KYC admin notification email failed:', error);
  }
}

/** ------------------------------------------------------------------ */
/** KYC approved — organizer notification                                */
/** ------------------------------------------------------------------ */
export async function sendKYCApprovedEmail(opts: {
  to: string;
  organizerName: string;
  dashboardUrl: string;
}) {
  const { to, organizerName, dashboardUrl } = opts;
  const subject = "You're verified. Go get your money.";
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">ID checks out. Withdrawals are open.</div>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:520px;background:#fff;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,.05);overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#0D0D0D,#1A1A1A);padding:32px 40px;text-align:center;">
<div style="margin-bottom:8px;font-size:28px;font-weight:800;"><span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span></div>
<p style="color:rgba(255,255,255,.75);font-size:13px;margin:0;">The right time for every event.</p>
</td></tr>
<tr><td style="padding:40px 40px 32px;">
<h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">Verified. ✅</h1>
<p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 24px;">Your ID checks out, ${organizerName}. Withdrawals are open — your earnings are yours to move whenever you want.</p>
<div style="background:#F5F0E8;border:1px solid #B3D6BC;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
<p style="margin:0;font-size:13px;color:#335A3E;font-weight:700;">🎉 You're all set!</p>
<p style="margin:8px 0 0;font-size:13px;color:#3D6B4A;line-height:1.6;">Head to your finances dashboard to request your first withdrawal.</p>
</div>
<table width="100%" cellpadding="0" cellspacing="0">
<tr><td align="center">
<a href="${dashboardUrl}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#fff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;">Open your finances →</a>
</td></tr>
</table>
</td></tr>
<tr><td style="padding:24px 40px;text-align:center;border-top:1px solid #E0DAD0;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<p style="font-size:11px;color:#E0DAD0;margin:0;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System<br/>hello@asikko.com</p>
</td></tr>
</table></td></tr></table></body></html>`;
  try {
    await sendEmail(to, subject, html);
  } catch (error) {
    console.error('⚠ KYC approval email failed:', error);
  }
}

/** ------------------------------------------------------------------ */
/** KYC submitted — organizer submission confirmation                    */
/** ------------------------------------------------------------------ */
export async function sendKYCPendingOrganizerEmail(opts: {
  to: string;
  organizerName: string;
  documentType: string;
  dashboardUrl: string;
}) {
  const { to, organizerName, documentType, dashboardUrl } = opts;
  const subject = `Got your ID, ${organizerName}`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">In review. 24–48 hours.</div>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:520px;background:#fff;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,.05);overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#0D0D0D,#1A1A1A);padding:32px 40px;text-align:center;">
<div style="margin-bottom:8px;font-size:28px;font-weight:800;"><span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span></div>
<p style="color:rgba(255,255,255,.75);font-size:13px;margin:0;">The right time for every event.</p>
</td></tr>
<tr><td style="padding:40px 40px 32px;">
<h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">ID received. KKo's checking it.</h1>
<p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 24px;">Your ${documentType} is in and under review. Most clear within 24–48 hours. We'll email you the moment you're verified — or if we need a sharper copy.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;border-radius:14px;padding:24px;margin-bottom:24px;">
<tr><td style="padding-bottom:12px;">
<p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Document Submitted</p>
<p style="margin:4px 0 0;font-size:14px;color:#1A1A1A;">${documentType}</p>
</td></tr>
<tr><td style="border-top:1px solid #E0DAD0;padding-top:12px;">
<p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Status</p>
<p style="margin:4px 0 0;font-size:14px;color:#D4A325;font-weight:700;">⏳ Pending Review</p>
</td></tr>
</table>
<div style="background:#FDF8E8;border:1px solid #F7E098;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
<p style="margin:0;font-size:13px;color:#7A5C14;font-weight:700;">⏳ What happens next?</p>
<p style="margin:8px 0 0;font-size:13px;color:#4E3A0C;line-height:1.6;">Our team typically reviews documents within 24–48 hours. You will receive an email once your verification is approved or if we need you to resubmit.</p>
</div>
<table width="100%" cellpadding="0" cellspacing="0">
<tr><td align="center">
<a href="${dashboardUrl}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#fff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;">View dashboard →</a>
</td></tr>
</table>
</td></tr>
<tr><td style="padding:24px 40px;text-align:center;border-top:1px solid #E0DAD0;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<p style="font-size:11px;color:#E0DAD0;margin:0;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System<br/>hello@asikko.com</p>
</td></tr>
</table></td></tr></table></body></html>`;
  try {
    await sendEmail(to, subject, html);
  } catch (error) {
    console.error('⚠ KYC pending organizer email failed:', error);
  }
}

/** ------------------------------------------------------------------ */
/** KYC rejected — organizer rejection notification with reupload guide  */
/** ------------------------------------------------------------------ */
export async function sendKYCRejectedEmail(opts: {
  to: string;
  organizerName: string;
  rejectionReason?: string;
  dashboardUrl: string;
}) {
  const { to, organizerName, rejectionReason, dashboardUrl } = opts;
  const subject = "Quick fix on your ID";
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">Didn't pass this time — two minutes to fix.</div>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:520px;background:#fff;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,.05);overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#0D0D0D,#1A1A1A);padding:32px 40px;text-align:center;">
<div style="margin-bottom:8px;font-size:28px;font-weight:800;"><span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span></div>
<p style="color:rgba(255,255,255,.75);font-size:13px;margin:0;">The right time for every event.</p>
</td></tr>
<tr><td style="padding:40px 40px 32px;">
<h1 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">We couldn't verify it — yet.</h1>
<p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 24px;">Your ID didn't pass this round, ${organizerName}. It happens. Here's exactly why and how to clear it fast.</p>
${rejectionReason ? `
<table width="100%" cellpadding="0" cellspacing="0" style="background:#FFF3F0;border:1px solid #FFC4B8;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
<tr><td>
<p style="margin:0;font-size:11px;font-weight:700;color:#E02C10;letter-spacing:1.5px;text-transform:uppercase;">Why</p>
<p style="margin:8px 0 0;font-size:14px;color:#1A1A1A;line-height:1.6;">${rejectionReason}</p>
</td></tr>
</table>` : ''}
<div style="background:#F5F0E8;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
<p style="margin:0;font-size:13px;color:#FF3D1F;font-weight:700;">🔄 How to fix this</p>
<ul style="margin:10px 0 0;padding-left:18px;font-size:13px;color:#7A7570;line-height:1.8;">
<li>Use a valid, unexpired ID</li>
<li>Full frame, in focus — no glare, no cut corners</li>
<li>Still stuck? Try a Passport, Voter's Card, or Driver's Licence.</li>
</ul>
</div>
<table width="100%" cellpadding="0" cellspacing="0">
<tr><td align="center">
<a href="${dashboardUrl}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#fff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;">Resubmit now →</a>
</td></tr>
</table>
<p style="font-size:12px;color:#7A7570;text-align:center;margin:20px 0 0;">Stuck? Reply here. We'll walk you through it.</p>
</td></tr>
<tr><td style="padding:24px 40px;text-align:center;border-top:1px solid #E0DAD0;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<p style="font-size:11px;color:#E0DAD0;margin:0;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System<br/>hello@asikko.com</p>
</td></tr>
</table></td></tr></table></body></html>`;
  try {
    await sendEmail(to, subject, html);
  } catch (error) {
    console.error('⚠ KYC rejection email failed:', error);
  }
}

/** ------------------------------------------------------------------ */
/** Abandoned checkout — reminder email to complete ticket purchase      */
/** ------------------------------------------------------------------ */
export async function sendAbandonedCheckoutEmail(opts: {
  to: string;
  recipientName: string;
  eventTitle: string;
  eventSlug: string;
  eventDate: string;
  location: string | null;
  ticketTypeName: string;
  quantity: number;
  amount: number;
  eventImageUrl: string | null;
  windowLabel: string;         // "2 hours" | "12 hours" | "24 hours"
  siteUrl: string;
}) {
  const {
    to, recipientName, eventTitle, eventSlug, eventDate,
    location, ticketTypeName, quantity, amount, eventImageUrl,
    windowLabel, siteUrl,
  } = opts;

  const checkoutUrl = `${siteUrl}/events/${eventSlug}`;
  const formattedDate = new Date(eventDate).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos",
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });
  const formattedAmount = amount > 0 ? `₦${amount.toLocaleString()}` : "Free";
  const is24h = windowLabel === "24 hours";

  const subject = is24h
    ? `Last call for ${eventTitle}`
    : `Your ${eventTitle} ticket is still waiting 🎟️`;

  const urgencyMsg = is24h
    ? "Last call. Don't miss this one."
    : "You're one tap away.";

  const preheader = is24h
    ? "Final nudge. Tickets are limited."
    : "One tap and your spot's locked.";

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background-color:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${preheader}</div>
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8;padding:48px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:560px;background:#F5F0E8;border-radius:20px;border:1px solid #E0DAD0;box-shadow:0 4px 24px rgba(0,0,0,0.06);overflow:hidden;">

<!-- Header -->
<tr><td style="background:linear-gradient(135deg,#0D0D0D 0%,#1A1A1A 100%);padding:28px 40px 24px;text-align:center;">
<div style="font-size:28px;font-weight:800;letter-spacing:-0.5px;margin-bottom:6px;">
  <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
</div>
<p style="color:rgba(255,255,255,0.70);font-size:12px;margin:0;letter-spacing:0.5px;">The right time for every event.</p>
</td></tr>

${eventImageUrl ? `
<!-- Event image -->
<tr><td style="padding:0;">
<img src="${eventImageUrl}" alt="${eventTitle}" style="width:100%;height:200px;object-fit:cover;display:block;" />
</td></tr>` : ''}

<!-- Body -->
<tr><td style="padding:36px 40px 28px;">
<p style="font-size:14px;color:#7A7570;margin:0 0 6px;">Hey <strong style="color:#1A1A1A;">${recipientName}</strong>,</p>
<h1 style="font-size:20px;font-weight:800;color:#1A1A1A;margin:0 0 12px;line-height:1.3;">${urgencyMsg}</h1>
<p style="font-size:14px;color:#7A7570;line-height:1.6;margin:0 0 24px;">Your spot at <strong style="color:#1A1A1A;">${eventTitle}</strong> isn't locked in yet. ${ticketTypeName} × ${quantity} — ${formattedAmount}. Finish before it sells out.</p>

<!-- Event details card -->
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;border-radius:14px;padding:20px 24px;margin-bottom:24px;">
  <tr><td style="padding-bottom:10px;">
    <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Event</p>
    <p style="margin:4px 0 0;font-size:15px;font-weight:700;color:#1A1A1A;">${eventTitle}</p>
  </td></tr>
  <tr><td style="border-top:1px solid #E0DAD0;padding:10px 0;">
    <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Date</p>
    <p style="margin:4px 0 0;font-size:13px;color:#1A1A1A;">📅 ${formattedDate}</p>
  </td></tr>
  ${location ? `<tr><td style="border-top:1px solid #E0DAD0;padding:10px 0;">
    <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Location</p>
    <p style="margin:4px 0 0;font-size:13px;color:#1A1A1A;">📍 ${location}</p>
  </td></tr>` : ''}
  <tr><td style="border-top:1px solid #E0DAD0;padding:10px 0;">
    <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Your Order</p>
    <p style="margin:4px 0 0;font-size:13px;color:#1A1A1A;">${ticketTypeName} × ${quantity}</p>
  </td></tr>
  <tr><td style="border-top:1px solid #E0DAD0;padding-top:10px;">
    <p style="margin:0;font-size:11px;font-weight:700;color:#7A7570;letter-spacing:1.5px;text-transform:uppercase;">Total</p>
    <p style="margin:4px 0 0;font-size:16px;font-weight:800;color:#FF3D1F;">${formattedAmount}</p>
  </td></tr>
</table>

<!-- CTA -->
<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
<tr><td align="center">
<a href="${checkoutUrl}" style="display:inline-block;padding:15px 36px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#F5F0E8;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;letter-spacing:0.3px;">
  🎟️ Finish my order
</a>
</td></tr>
</table>

${is24h ? `<div style="background:#FDF8E8;border:1px solid #F7E098;border-radius:12px;padding:14px 20px;text-align:center;margin-bottom:8px;">
<p style="margin:0;font-size:13px;color:#7A5C14;font-weight:700;">⏰ Final Reminder — don't miss out!</p>
<p style="margin:4px 0 0;font-size:12px;color:#4E3A0C;">Last reminder we'll send. After this, the spot's open to everyone.</p>
</div>` : ''}

<p style="font-size:12px;color:#7A7570;text-align:center;margin:16px 0 0;line-height:1.6;">
  Changed your mind? No stress — ignore this.<br/>
  Questions? <a href="mailto:hello@asikko.com" style="color:#FF3D1F;text-decoration:none;font-weight:600;">hello@asikko.com</a>
</p>
</td></tr>

<!-- Divider -->
<tr><td style="padding:0 40px;"><div style="height:1px;background:#E0DAD0;"></div></td></tr>

<!-- Footer -->
<tr><td style="padding:20px 40px;text-align:center;">
<img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
<p style="font-size:11px;color:#E0DAD0;margin:0;">Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System<br/>hello@asikko.com</p>
</td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;

  const ok = await sendEmail(to, subject, html);
  if (!ok) {
    throw new Error(`sendEmail returned false for abandoned checkout reminder → ${to}`);
  }
}

/** ================================================================== */
/** Registration approval + waitlist emails (free events)              */
/** ================================================================== */

/**
 * Send a branded registration email. Mirrors the free-checkout route's
 * graceful fallback: try the primary domain first, then fall back to the
 * onboarding@resend.dev sandbox sender if the primary send fails.
 */
async function sendRegistrationEmail(to: string, subject: string, html: string): Promise<void> {
  try {
    const result = await resend.emails.send({
      from: 'ASIKKO <hello@asikko.com>',
      to,
      subject,
      html,
    });
    if ((result as { error?: unknown }).error) {
      console.warn('Primary domain dispatch failed, retrying with sandbox onboarding@resend.dev...', (result as { error?: unknown }).error);
      await resend.emails.send({
        from: 'ASIKKO <onboarding@resend.dev>',
        to,
        subject: `[Sandbox] ${subject}`,
        html,
      });
    }
  } catch (err) {
    console.error('Registration email crashed, retrying with sandbox from address:', err);
    try {
      await resend.emails.send({
        from: 'ASIKKO <onboarding@resend.dev>',
        to,
        subject: `[Sandbox] ${subject}`,
        html,
      });
    } catch (fallbackErr) {
      console.error('Sandbox fallback dispatch failed:', fallbackErr);
    }
  }
}

/** Shared branded shell — header / body / footer matching the free route. */
export function registrationShell(opts: {
  emoji: string;
  tagline: string;
  bodyHtml: string;
  title: string;
}): string {
  const { emoji, tagline, bodyHtml, title } = opts;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0; padding:0; background-color:#F5F0E8; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F5F0E8; padding:48px 16px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:560px; background:#F5F0E8; border-radius:24px; border:1px solid #E0DAD0; box-shadow:0 8px 32px rgba(0,0,0,0.04); overflow:hidden;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0D0D0D 0%,#1A1A1A 100%); padding:32px 40px; text-align:center;">
              <span style="font-size:28px;">${emoji}</span>
              <div style="margin-top:8px;">
                <span style="font-size:26px; font-weight:800; color:#F5F0E8; letter-spacing:-0.5px;">
                  <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
                </span>
              </div>
              <p style="color:rgba(255,255,255,0.7); font-size:12px; margin:4px 0 0; text-transform:uppercase; letter-spacing:1px;">${tagline}</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 24px 40px;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding:0 40px;">
              <div style="height:1px; background:#E0DAD0;"></div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px; text-align:center;">
              <img src="${KKO_WAVE_URL}" alt="KKo waving" width="44" height="44" style="display:block;margin:0 auto 10px;border-radius:10px;" />
              <p style="font-size:12px; color:#C9C1B4; margin:0 0 4px 0;">
                Sent by <strong style="color:#7A7570;">ASIKKO</strong> · Africa's Event Operating System
              </p>
              <p style="font-size:11px; color:#7A7570; margin:0 0 8px;">
                hello@asikko.com
              </p>
              <p style="font-size:11px; color:#7A7570; margin:0;">
                <a href="${SOCIAL_LINKS.instagram}" style="color:#FF3D1F; text-decoration:none; font-weight:600;">Instagram</a>
                &nbsp;·&nbsp;
                <a href="${SOCIAL_LINKS.x}" style="color:#FF3D1F; text-decoration:none; font-weight:600;">X</a>
                &nbsp;·&nbsp;
                <a href="${SOCIAL_LINKS.tiktok}" style="color:#FF3D1F; text-decoration:none; font-weight:600;">TikTok</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Reusable event-details card for registration emails. */
function eventDetailsCard(opts: {
  eventTitle: string;
  eventDate: string;
  eventLocation: string;
  eventBannerUrl?: string;
}): string {
  const { eventTitle, eventDate, eventLocation, eventBannerUrl } = opts;
  return `
    <div style="background:#F5F0E8; border:1px solid #E0DAD0; border-radius:16px; padding:20px; margin-bottom:32px;">
      ${eventBannerUrl ? `<img src="${eventBannerUrl}" alt="Event Banner" style="width:100%; height:160px; object-fit:cover; border-radius:8px; margin-bottom:16px;" />` : ""}
      <h3 style="margin:0 0 8px 0; font-size:18px; font-weight:700; color:#FF3D1F;">${eventTitle}</h3>
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Date:</strong> ${eventDate}</td></tr>
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Where:</strong> ${eventLocation}</td></tr>
      </table>
    </div>`;
}

/** Registrant: request received, pending organizer approval. NO meeting link. */
export async function sendRegistrationPendingEmail(opts: {
  to: string;
  eventTitle: string;
  eventDate: string;
  eventLocation: string;
  isVirtual?: boolean;
  eventBannerUrl?: string;
}) {
  const { to, eventTitle, eventDate, eventLocation, isVirtual, eventBannerUrl } = opts;
  const subject = `You're in line for ${eventTitle}`;
  const venueNote = isVirtual ? "This is a virtual event." : eventLocation;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px 0;">You're in the queue. ⏳</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
      You're registered for ${eventTitle} — now the organizer just needs to wave you in. We'll send ${isVirtual ? "your join link" : "your ticket"} the second they do.
    </p>
    ${eventDetailsCard({ eventTitle, eventDate, eventLocation: venueNote, eventBannerUrl })}
    <div style="background:#FDF8E8; border:1px solid #F7E098; border-radius:14px; padding:18px 22px;">
      <p style="margin:0; font-size:13px; color:#7A5C14; font-weight:700;">⏳ What happens next?</p>
      <p style="margin:8px 0 0; font-size:13px; color:#4E3A0C; line-height:1.6;">Nothing to do right now. KKo's watching the gate.</p>
    </div>`;
  await sendRegistrationEmail(to, subject, registrationShell({
    emoji: "⏳", tagline: "Registration Pending", title: "Registration Pending", bodyHtml: body,
  }));
}

/**
 * Organizer's custom note for ticket delivery emails (events.custom_message).
 * Returns "" when unset so callers can interpolate it anywhere, safely.
 */
export function organizerMessageHtml(message?: string | null): string {
  const trimmed = message?.trim();
  if (!trimmed) return "";
  return `
    <div style="background:#FFF3E9; border:1px solid #FFCDB8; border-radius:16px; padding:20px; margin-bottom:32px;">
      <p style="margin:0 0 8px 0; font-size:11px; font-weight:700; color:#FF3D1F; letter-spacing:1px; text-transform:uppercase;">A note from the organizer</p>
      <p style="margin:0; font-size:14px; color:#111111; line-height:1.7; white-space:pre-wrap;">${trimmed}</p>
    </div>`;
}

/** Registrant: approved. Includes meeting link for virtual, QR tickets always. */
export async function sendRegistrationApprovedEmail(opts: {
  to: string;
  eventTitle: string;
  eventDate: string;
  eventLocation: string;
  isVirtual?: boolean;
  meetingLink?: string;
  meetingPassword?: string;
  tickets: Array<{ uniqueCode: string; qrCodeUrl: string }>;
  eventBannerUrl?: string;
  customMessage?: string | null;
}) {
  const {
    to, eventTitle, eventDate, eventLocation, isVirtual,
    meetingLink, meetingPassword, tickets, eventBannerUrl, customMessage,
  } = opts;
  const subject = `You're in — ${eventTitle} 🎟️`;

  let ticketsHtml = "";
  for (const t of tickets) {
    ticketsHtml += `
      <div style="background:#F5F0E8; border:1px solid #E0DAD0; border-radius:16px; padding:24px; margin-bottom:20px; box-shadow:0 4px 12px rgba(0,0,0,0.02); text-align:center;">
        <p style="margin:0 0 16px 0; font-size:16px; font-weight:700; color:#FF3D1F; font-family:monospace;">${t.uniqueCode}</p>
        <div style="margin:16px auto; width:200px; height:200px; text-align:center;">
          <img src="${t.qrCodeUrl}" alt="Ticket QR Code" style="width:200px; height:200px; border-radius:8px;" />
        </div>
        <p style="margin:12px 0 0 0; font-size:12px; color:#7A7570;">Show this QR at the door.</p>
      </div>`;
  }

  const meetingHtml = isVirtual && meetingLink ? `
    <div style="background:#F5F0E8; border:1px solid #D9EADF; border-radius:16px; padding:20px; margin-bottom:32px;">
      <h4 style="margin:0 0 10px 0; font-size:14px; font-weight:700; color:#335A3E;">🔗 Join online</h4>
      <p style="margin:0 0 6px 0; font-size:13px; color:#284734; line-height:1.5;">
        <strong>Meeting Link:</strong> <a href="${meetingLink}" style="color:#FF3D1F; font-weight:bold; text-decoration:underline; word-break:break-all;">${meetingLink}</a>
      </p>
      ${meetingPassword ? `<p style="margin:0; font-size:13px; color:#284734;"><strong>Passcode:</strong> <span style="font-family:monospace; background:#F5F0E8; border:1px solid #D9EADF; padding:2px 8px; border-radius:6px; font-weight:bold;">${meetingPassword}</span></p>` : ""}
    </div>` : "";

  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px 0;">You're in. 🎉</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
      The organizer waved you in. ${isVirtual ? "Your link and ticket are below — save them." : "Your ticket's below. Show the QR at the door and walk straight in."}
    </p>
    ${eventDetailsCard({ eventTitle, eventDate, eventLocation: isVirtual ? "Virtual event" : eventLocation, eventBannerUrl })}
    ${meetingHtml}
    ${organizerMessageHtml(customMessage)}
    <h4 style="font-size:14px; font-weight:700; color:#1A1A1A; margin:0 0 16px 0; text-transform:uppercase; letter-spacing:0.5px;">Your ticket${tickets.length > 1 ? `s (${tickets.length})` : ""}</h4>
    ${ticketsHtml}`;

  await sendRegistrationEmail(to, subject, registrationShell({
    emoji: "🎟️", tagline: "Registration Approved", title: "You're Approved", bodyHtml: body,
  }));
}

/** Registrant: waitlisted (capacity full). NO meeting link. */
export async function sendRegistrationWaitlistEmail(opts: {
  to: string;
  eventTitle: string;
  eventDate: string;
  eventLocation: string;
  isVirtual?: boolean;
  eventBannerUrl?: string;
}) {
  const { to, eventTitle, eventDate, eventLocation, isVirtual, eventBannerUrl } = opts;
  const subject = `You're on the list for ${eventTitle}`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px 0;">You're on the waitlist. 📋</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
      ${eventTitle} is full right now — but spots open up. You're on the list, and the second one frees we'll send ${isVirtual ? "your join link" : "your ticket"} automatically.
    </p>
    ${eventDetailsCard({ eventTitle, eventDate, eventLocation: isVirtual ? "Virtual event" : eventLocation, eventBannerUrl })}
    <div style="background:#FFF3F0; border:1px solid #FFC4B8; border-radius:14px; padding:18px 22px;">
      <p style="margin:0; font-size:13px; color:#E02C10; font-weight:700;">📋 What happens next?</p>
      <p style="margin:8px 0 0; font-size:13px; color:#B81F08; line-height:1.6;">Nothing to refresh. We've got you.</p>
    </div>`;
  await sendRegistrationEmail(to, subject, registrationShell({
    emoji: "📋", tagline: "Added to Waitlist", title: "You're on the Waitlist", bodyHtml: body,
  }));
}

/** Registrant: request declined. NO meeting link. */
export async function sendRegistrationRejectedEmail(opts: {
  to: string;
  eventTitle: string;
  eventDate: string;
  eventLocation: string;
  isVirtual?: boolean;
  eventBannerUrl?: string;
}) {
  const { to, eventTitle, eventDate, eventLocation, isVirtual, eventBannerUrl } = opts;
  const subject = `Update on ${eventTitle}`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px 0;">Not this time.</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
      The organizer couldn't approve your spot for ${eventTitle}. It happens — and it's not the end. Plenty more events are live right now.
    </p>
    ${eventDetailsCard({ eventTitle, eventDate, eventLocation: isVirtual ? "Virtual event" : eventLocation, eventBannerUrl })}
    <p style="font-size:13px; color:#7A7570; line-height:1.6; margin:0; text-align:center;">
      Think it's a mix-up? Reach the organizer or email <a href="mailto:hello@asikko.com" style="color:#FF3D1F; text-decoration:underline;">hello@asikko.com</a>.
    </p>`;
  await sendRegistrationEmail(to, subject, registrationShell({
    emoji: "📨", tagline: "Registration Update", title: "Registration Update", bodyHtml: body,
  }));
}

/** Organizer: a new registration awaits approval. */
export async function sendOrganizerPendingRequestEmail(opts: {
  to: string;
  organizerName?: string;
  eventTitle: string;
  buyerName: string;
  buyerEmail: string;
  ticketTypeName: string;
  quantity: number;
}) {
  const { to, organizerName, eventTitle, buyerName, buyerEmail, ticketTypeName, quantity } = opts;
  const subject = `Someone wants in: ${eventTitle}`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px 0;">New request at the gate.</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
      Hey ${organizerName || 'there'}, ${buyerName} wants ${quantity}× ${ticketTypeName} for ${eventTitle}. Your call — wave them in or hold.
    </p>
    <div style="background:#F5F0E8; border:1px solid #E0DAD0; border-radius:16px; padding:20px; margin-bottom:24px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Name:</strong> ${buyerName}</td></tr>
        <tr><td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Email:</strong> ${buyerEmail}</td></tr>
        <tr><td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Ticket Type:</strong> ${ticketTypeName}</td></tr>
        <tr><td style="padding:6px 0; font-size:13px; color:#7A7570;"><strong>Quantity:</strong> ${quantity}</td></tr>
      </table>
    </div>
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <a href="https://asikko.com/organizer/attendees" style="display:inline-block; padding:14px 32px; background:linear-gradient(135deg,#FF3D1F,#E02C10); color:#F5F0E8; font-size:15px; font-weight:700; text-decoration:none; border-radius:12px;">Review the request →</a>
      </td></tr>
    </table>`;
  await sendRegistrationEmail(to, subject, registrationShell({
    emoji: "🔔", tagline: "Approval Needed", title: "New Registration", bodyHtml: body,
  }));
}

/** ================================================================== */
/** Asikko FlexPay — «Reserve Now. Pay Your Way.»                       */
/** Warm, encouraging copy. Never debt-collection.                      */
/** ================================================================== */

const FLEXPAY_SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";

function flexPayProgressBar(percent: number): string {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  return `
    <div style="background:#EDE7DC; border-radius:999px; height:14px; width:100%; overflow:hidden; margin:4px 0 6px;">
      <div style="background:linear-gradient(135deg,#FF3D1F,#E02C10); height:14px; width:${p}%; border-radius:999px;"></div>
    </div>
    <p style="margin:0 0 20px; font-size:12px; font-weight:700; color:#FF3D1F;">${p}% paid</p>`;
}

function flexPayCta(href: string, label: string): string {
  return `
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <a href="${href}" style="display:inline-block; padding:14px 32px; background:linear-gradient(135deg,#FF3D1F,#E02C10); color:#F5F0E8; font-size:15px; font-weight:700; text-decoration:none; border-radius:12px;">${label}</a>
      </td></tr>
    </table>`;
}

/** Sent right after the first (reservation) payment succeeds. */
export async function sendFlexPayFirstPaymentEmail(opts: {
  to: string;
  recipientName?: string;
  eventTitle: string;
  eventSlug?: string;
  percent: number;
  paid: number;
  remaining: number;
  deadline?: string;
  eventBanner?: string | null;
}) {
  const { to, recipientName, eventTitle, percent, paid, remaining, deadline, eventBanner } = opts;
  const deadlineText = deadline
    ? new Date(deadline).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })
    : "the event start";
  const subject = `You're in! ${eventTitle} is reserved 🎟️`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px;">Your spot is reserved. 🎉</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 20px;">
      Nice one${recipientName ? `, ${recipientName}` : ""} — your ticket for <strong style="color:#1A1A1A;">${eventTitle}</strong> is held with FlexPay. Pay the rest your way, any amount, anytime before ${deadlineText}.
    </p>
    ${eventBanner ? `<img src="${eventBanner}" alt="${eventTitle}" style="width:100%; height:160px; object-fit:cover; border-radius:12px; margin-bottom:20px;" />` : ""}
    ${flexPayProgressBar(percent)}
    <div style="background:#F5F0E8; border:1px solid #E0DAD0; border-radius:16px; padding:18px 20px; margin-bottom:24px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Paid so far:</strong> ₦${paid.toLocaleString()}</td></tr>
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Remaining:</strong> ₦${remaining.toLocaleString()}</td></tr>
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Complete before:</strong> ${deadlineText}</td></tr>
      </table>
    </div>
    <p style="font-size:13px; color:#7A7570; line-height:1.6; margin:0 0 24px;">Your QR ticket lands the moment you finish paying. No rush — take it at your pace.</p>
    ${flexPayCta(`${FLEXPAY_SITE}/dashboard/flexpay`, "View my plan →")}`;
  await sendEmail(to, subject, registrationShell({ emoji: "🎟️", tagline: "Reserve Now. Pay Your Way.", title: "Reservation Confirmed", bodyHtml: body }));
}

/** Sent after each subsequent (non-final) installment. */
export async function sendFlexPayInstallmentPaidEmail(opts: {
  to: string;
  recipientName?: string;
  eventTitle: string;
  percent: number;
  paid: number;
  remaining: number;
  eventBanner?: string | null;
}) {
  const { to, recipientName, eventTitle, percent, paid, remaining } = opts;
  const subject = `You're ${Math.round(percent)}% there 🎉`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px;">Payment received — you're ${Math.round(percent)}% there.</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 20px;">
      Lovely${recipientName ? `, ${recipientName}` : ""}. Only <strong style="color:#FF3D1F;">₦${remaining.toLocaleString()}</strong> left on <strong style="color:#1A1A1A;">${eventTitle}</strong>. Your ticket is almost yours.
    </p>
    ${flexPayProgressBar(percent)}
    <div style="background:#F5F0E8; border:1px solid #E0DAD0; border-radius:16px; padding:18px 20px; margin-bottom:24px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Paid so far:</strong> ₦${paid.toLocaleString()}</td></tr>
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong>Remaining:</strong> ₦${remaining.toLocaleString()}</td></tr>
      </table>
    </div>
    ${flexPayCta(`${FLEXPAY_SITE}/dashboard/flexpay`, "Continue payment →")}`;
  await sendEmail(to, subject, registrationShell({ emoji: "📈", tagline: "Reserve Now. Pay Your Way.", title: "Payment Received", bodyHtml: body }));
}

/** Optional: balance fully cleared (ticket issuance follows). */
export async function sendFlexPayBalanceCompletedEmail(opts: {
  to: string;
  recipientName?: string;
  eventTitle: string;
}) {
  const { to, recipientName, eventTitle } = opts;
  const subject = `Balance cleared — ${eventTitle} 🎉`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px;">That's it — you're fully paid! 🎉</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 24px;">
      Brilliant${recipientName ? `, ${recipientName}` : ""}. Your FlexPay plan for <strong style="color:#1A1A1A;">${eventTitle}</strong> is complete. We're generating your QR ticket now — it'll be in your Tickets dashboard in moments.
    </p>
    ${flexPayCta(`${FLEXPAY_SITE}/dashboard/tickets`, "Go to my tickets →")}`;
  await sendEmail(to, subject, registrationShell({ emoji: "✅", tagline: "Reserve Now. Pay Your Way.", title: "Balance Cleared", bodyHtml: body }));
}

/** Sent when the plan completes and the QR ticket is issued. */
export async function sendFlexPayTicketIssuedEmail(opts: {
  to: string;
  recipientName?: string;
  eventTitle: string;
  eventSlug?: string;
  totalPaid: number;
  ticketCount: number;
  eventBanner?: string | null;
}) {
  const { to, recipientName, eventTitle, totalPaid, ticketCount, eventBanner } = opts;
  const subject = `🎉 Your ticket is ready — ${eventTitle}`;
  const body = `
    <h2 style="font-size:24px; font-weight:800; color:#1A1A1A; margin:0 0 8px;">Congratulations! 🎉</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 20px;">
      ${recipientName ? `${recipientName}, your` : "Your"} reservation for <strong style="color:#1A1A1A;">${eventTitle}</strong> is complete and your QR ${ticketCount > 1 ? "tickets are" : "ticket is"} ready. Find ${ticketCount > 1 ? "them" : "it"} in your Tickets dashboard.
    </p>
    ${eventBanner ? `<img src="${eventBanner}" alt="${eventTitle}" style="width:100%; height:160px; object-fit:cover; border-radius:12px; margin-bottom:20px;" />` : ""}
    <div style="background:#F5F0E8; border:1px solid #D9EADF; border-radius:16px; padding:18px 20px; margin-bottom:24px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:4px 0; font-size:13px; color:#284734;"><strong>Total paid:</strong> ₦${totalPaid.toLocaleString()}</td></tr>
        <tr><td style="padding:4px 0; font-size:13px; color:#284734;"><strong>Tickets:</strong> ${ticketCount}</td></tr>
      </table>
    </div>
    ${flexPayCta(`${FLEXPAY_SITE}/dashboard/tickets`, "View my ticket →")}`;
  await sendEmail(to, subject, registrationShell({ emoji: "🎉", tagline: "Reserve Now. Pay Your Way.", title: "Ticket Ready", bodyHtml: body }));
}

/** Friendly outstanding-balance reminder. windowLabel drives urgency wording. */
export async function sendFlexPayReminderEmail(opts: {
  to: string;
  recipientName?: string;
  eventTitle: string;
  percent: number;
  remaining: number;
  deadline?: string;
  windowLabel?: "72h" | "24h" | "general";
  eventBanner?: string | null;
}) {
  const { to, recipientName, eventTitle, percent, remaining, deadline, windowLabel = "general" } = opts;
  const deadlineText = deadline
    ? new Date(deadline).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })
    : "the event start";
  const subject =
    windowLabel === "72h"
      ? `3 days to go — ₦${remaining.toLocaleString()} left on ${eventTitle}`
      : windowLabel === "24h"
      ? `Last day to lock in ${eventTitle} 🎟️`
      : `Almost there — ${eventTitle}`;
  const lead =
    windowLabel === "24h"
      ? `Just a heads-up${recipientName ? `, ${recipientName}` : ""} — ${eventTitle} starts soon. Finish the last <strong style="color:#FF3D1F;">₦${remaining.toLocaleString()}</strong> before ${deadlineText} and your ticket is yours.`
      : `You're ${Math.round(percent)}% of the way to <strong style="color:#1A1A1A;">${eventTitle}</strong>${recipientName ? `, ${recipientName}` : ""}. Only <strong style="color:#FF3D1F;">₦${remaining.toLocaleString()}</strong> left — complete it anytime before ${deadlineText}.`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px;">Your ticket is almost yours.</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 20px;">${lead}</p>
    ${flexPayProgressBar(percent)}
    ${flexPayCta(`${FLEXPAY_SITE}/dashboard/flexpay`, "Complete payment →")}`;
  await sendEmail(to, subject, registrationShell({ emoji: "⏳", tagline: "Reserve Now. Pay Your Way.", title: "Outstanding Balance", bodyHtml: body }), undefined, { from: ALERTS_EMAIL });
}

/** Sent when an incomplete plan expires at event start. Gentle, never harsh. */
export async function sendFlexPayCancellationEmail(opts: {
  to: string;
  recipientName?: string;
  eventTitle: string;
  paid: number;
}) {
  const { to, recipientName, eventTitle, paid } = opts;
  const subject = `About your ${eventTitle} reservation`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px;">Your reservation has closed.</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 20px;">
      Hi${recipientName ? ` ${recipientName}` : ""}, <strong style="color:#1A1A1A;">${eventTitle}</strong> has now started, so its FlexPay plan has closed and a ticket wasn't issued. Per the FlexPay terms you accepted, payments made (₦${paid.toLocaleString()}) are non-refundable once the event begins.
    </p>
    <p style="font-size:13px; color:#7A7570; line-height:1.6; margin:0 0 24px;">
      We'd genuinely love to see you at the next one — reserve early with just 30% upfront and finish at your pace.
    </p>
    ${flexPayCta(`${FLEXPAY_SITE}/events`, "Explore upcoming events →")}`;
  await sendEmail(to, subject, registrationShell({ emoji: "🗓️", tagline: "Reserve Now. Pay Your Way.", title: "Reservation Closed", bodyHtml: body }));
}

/** Sent to the organizer when held FlexPay funds are released to their wallet. */
export async function sendOrganizerFundsReleasedEmail(opts: {
  to: string;
  organizerName?: string;
  eventTitle: string;
  amount: number;
  reason: "completed" | "event_started";
}) {
  const { to, organizerName, eventTitle, amount, reason } = opts;
  const why =
    reason === "completed"
      ? `A buyer just completed their FlexPay plan for <strong style="color:#1A1A1A;">${eventTitle}</strong>.`
      : `<strong style="color:#1A1A1A;">${eventTitle}</strong> has started, so the held FlexPay balances for it have settled.`;
  const subject = `₦${amount.toLocaleString()} from FlexPay is now in your wallet`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px;">Your money's moving. 💰</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 20px;">
      Hi${organizerName ? ` ${organizerName}` : ""}, ${why} We've moved <strong style="color:#1A1A1A;">₦${amount.toLocaleString()}</strong> from FlexPay escrow into your available wallet balance — ready to withdraw.
    </p>
    <div style="background:#F5F0E8; border:1px solid #D9EADF; border-radius:16px; padding:18px 20px; margin-bottom:24px;">
      <p style="margin:0; font-size:13px; color:#284734;">FlexPay installments are held while a plan is in progress, then released to you once it's fully paid or the event begins. This keeps refunds clean and your earnings reliable.</p>
    </div>
    ${flexPayCta(`${FLEXPAY_SITE}/organizer/finances`, "View my wallet →")}`;
  await sendEmail(to, subject, registrationShell({ emoji: "💰", tagline: "FlexPay Settlement", title: "Funds Released", bodyHtml: body }));
}

/** Sent to the customer when an admin approves a FlexPay refund — full breakdown. */
export async function sendFlexPayRefundApprovedEmail(opts: {
  to: string;
  recipientName?: string;
  eventTitle: string;
  totalPaid: number;
  deposit: number;
  processingFee: number;
  refundAmount: number;
  refundReference: string | null;
}) {
  const { to, recipientName, eventTitle, totalPaid, deposit, processingFee, refundAmount, refundReference } = opts;
  const subject = `Your refund is approved — ${eventTitle}`;
  const row = (label: string, value: string, strong = false) =>
    `<tr>
      <td style="padding:6px 0; font-size:13px; color:#7A7570;">${label}</td>
      <td style="padding:6px 0; font-size:13px; text-align:right; ${strong ? "font-weight:800; color:#1A1A1A;" : "color:#1A1A1A;"}">${value}</td>
    </tr>`;
  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#1A1A1A; margin:0 0 8px;">Your refund is approved.</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 20px;">
      ${recipientName ? `${recipientName}, we've` : "We've"} approved your FlexPay refund for <strong style="color:#1A1A1A;">${eventTitle}</strong>.
      It will be sent to your bank account shortly. Here's the full breakdown:
    </p>
    <div style="background:#F5F0E8; border:1px solid #E0DAD0; border-radius:16px; padding:18px 20px; margin-bottom:20px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        ${row("Total paid", `₦${totalPaid.toLocaleString()}`)}
        ${row("Reservation deposit (non-refundable)", `– ₦${deposit.toLocaleString()}`)}
        ${row("Processing fees", `– ₦${processingFee.toLocaleString()}`)}
        <tr><td colspan="2" style="border-top:1px solid #E0DAD0; padding-top:6px;"></td></tr>
        ${row("Refund amount", `₦${refundAmount.toLocaleString()}`, true)}
        ${refundReference ? row("Refund reference", refundReference) : ""}
      </table>
    </div>
    <p style="font-size:12px; color:#7A7570; line-height:1.6; margin:0;">
      Your reservation deposit secured your ticket and was committed to the organizer, so it isn't refundable — only installments paid after it qualify.
    </p>`;
  await sendEmail(to, subject, registrationShell({ emoji: "💸", tagline: "Reserve Now. Pay Your Way.", title: "Refund Approved", bodyHtml: body }));
}

/** ------------------------------------------------------------------ */
/** Waitlist — a ticket opened up and the user has 24h to claim it      */
/** ------------------------------------------------------------------ */
export async function sendWaitlistTicketAvailableEmail(opts: {
  to: string;
  recipientName: string;
  eventTitle: string;
  eventSlug: string;
  position: number;
  claimUrl: string;
}) {
  const { to, recipientName, eventTitle, eventSlug, position, claimUrl } = opts;

  const subject = `A ticket opened up for ${eventTitle} 🎟️`;

  const body = `
    <h2 style="font-size:22px; font-weight:700; color:#111111; margin:0 0 8px 0;">Hi ${recipientName},</h2>
    <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
      Great news — a ticket for <strong>${eventTitle}</strong> just opened up, and you're next in line.
    </p>
    <div style="background:#F5F0E8; border:1px solid #E0DAD0; border-radius:16px; padding:18px 20px; margin-bottom:20px; text-align:center;">
      <p style="font-size:13px; color:#7A7570; margin:0 0 16px 0;">
        You were <strong>#${position}</strong> in line. You have <strong>24 hours</strong> to claim it before it moves to the next person.
      </p>
      <a href="${claimUrl}" style="display:inline-block; padding:14px 32px; background:linear-gradient(135deg,#FF3D1F,#E02C10); color:#fff; font-size:15px; font-weight:700; text-decoration:none; border-radius:12px;">Claim your ticket</a>
    </div>
    <p style="font-size:12px; color:#7A7570; text-align:center; margin:20px 0 0;">No longer interested? No worries — it just passes to the next person in line.</p>`;

  const sent = await sendEmail(to, subject, registrationShell({
    emoji: "✨",
    tagline: "Your spot just opened up",
    title: eventTitle,
    bodyHtml: body,
  }), undefined, { from: ALERTS_EMAIL });
  if (!sent) {
    console.error('⚠️ Waitlist ticket-available email not sent (Resend unavailable or failed)');
  }
}
