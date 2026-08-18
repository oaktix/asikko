import { sendEmail, registrationShell } from '@/lib/email';
import type { NotificationPayload } from '../types';

/**
 * Email channel adapter.
 *
 * Sends the payload to `userEmail`. If the caller supplied pre-built HTML
 * (`payload.html`) it is used verbatim; otherwise the plain `body` is wrapped
 * in the Asikko brand shell. `sendEmail` degrades gracefully and never throws.
 *
 * @returns true when the provider accepted the email, false otherwise.
 */
export async function sendViaEmail(
  userEmail: string,
  payload: NotificationPayload,
): Promise<boolean> {
  if (!userEmail) return false;

  const subject = payload.subject ?? payload.title;

  const html =
    payload.html ??
    registrationShell({
      emoji: '🔔',
      tagline: 'Never Miss the Moments That Matter.',
      title: payload.title,
      bodyHtml: `
        <h2 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 12px;">${payload.title}</h2>
        <p style="font-size:14px;color:#7A7570;line-height:1.7;margin:0 0 ${payload.link ? '28px' : '0'};">${payload.body}</p>
        ${
          payload.link
            ? `<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
                 <a href="${payload.link}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#F5F0E8;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;letter-spacing:0.3px;">View →</a>
               </td></tr></table>`
            : ''
        }`,
    });

  return sendEmail(userEmail, subject, html);
}
