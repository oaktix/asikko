import { registrationShell } from '@/lib/email';

// Asikko Amplify email templates — warm, premium, encouraging voice.
// Tagline: "Promote Events. Earn Rewards." Orange #0249E1 accents; the KKo
// mascot footer is baked into registrationShell.

const AMPLIFY_TAGLINE = 'Promote Events. Earn Rewards.';

/**
 * Escape untrusted text before interpolating into email HTML. Affiliate names,
 * organizer names and event titles are user-controlled and reach other users
 * (e.g. organizer-set event titles reach affiliates / buyers), so they must
 * never be able to inject markup. Safe for text nodes and quoted attributes.
 */
function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Format NGN currency consistently. */
function naira(n: number): string {
  return `₦${(Number(n) || 0).toLocaleString()}`;
}

function ctaButton(href: string, label: string): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
    <tr><td align="center">
      <a href="${esc(href)}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#0249E1,#EE3D5A);color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;letter-spacing:0.3px;">${label}</a>
    </td></tr>
  </table>`;
}

/** Affiliate joined a campaign — here are your link + promo code. */
export function campaignJoinedEmail(opts: {
  affiliateName: string;
  eventTitle: string;
  refLink: string;
  promoCode: string;
}): string {
  const { affiliateName, eventTitle, refLink, promoCode } = opts;
  const bodyHtml = `
    <h2 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 8px;">You're in, ${esc(affiliateName)}.</h2>
    <p style="font-size:14px;color:#80B0EC;line-height:1.7;margin:0 0 24px;">You're now an affiliate for <strong>${esc(eventTitle)}</strong>. Share your link, spread the word, and earn on every ticket you drive.</p>
    <div style="background:#FFFFFF;border:1px solid #80B0EC;border-radius:16px;padding:20px;margin-bottom:28px;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#0249E1;letter-spacing:1px;text-transform:uppercase;">Your referral link</p>
      <p style="margin:0 0 16px;font-size:14px;color:#111111;word-break:break-all;">${esc(refLink)}</p>
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#0249E1;letter-spacing:1px;text-transform:uppercase;">Your promo code</p>
      <p style="margin:0;font-size:20px;font-weight:800;color:#111111;letter-spacing:1px;">${esc(promoCode)}</p>
    </div>
    ${ctaButton(refLink, 'Start sharing →')}`;
  return registrationShell({ emoji: '🚀', tagline: AMPLIFY_TAGLINE, title: 'You joined a campaign', bodyHtml });
}

/** A sale was recorded for the affiliate (pending until the event ends). */
export function saleRecordedEmail(opts: {
  affiliateName: string;
  eventTitle: string;
  commission: number;
}): string {
  const { affiliateName, eventTitle, commission } = opts;
  const bodyHtml = `
    <h2 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 8px;">Nice one, ${esc(affiliateName)}! 🎉</h2>
    <p style="font-size:14px;color:#80B0EC;line-height:1.7;margin:0 0 24px;">Someone just bought a ticket to <strong>${esc(eventTitle)}</strong> through your link.</p>
    <div style="background:#FFFFFF;border:1px solid #80B0EC;border-radius:16px;padding:20px;margin-bottom:24px;text-align:center;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#0249E1;letter-spacing:1px;text-transform:uppercase;">Commission earned</p>
      <p style="margin:0;font-size:30px;font-weight:800;color:#111111;">${naira(commission)}</p>
    </div>
    <p style="font-size:13px;color:#80B0EC;line-height:1.7;margin:0;">Your earnings become withdrawable once the event has taken place. Keep sharing — momentum is everything.</p>`;
  return registrationShell({ emoji: '💸', tagline: AMPLIFY_TAGLINE, title: 'You made a sale', bodyHtml });
}

/** Commission is now approved and withdrawable (event ended). */
export function commissionWithdrawableEmail(opts: {
  affiliateName: string;
  eventTitle: string;
  amount: number;
}): string {
  const { affiliateName, eventTitle, amount } = opts;
  const bodyHtml = `
    <h2 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 8px;">Your earnings are ready, ${esc(affiliateName)}.</h2>
    <p style="font-size:14px;color:#80B0EC;line-height:1.7;margin:0 0 24px;"><strong>${esc(eventTitle)}</strong> has wrapped, so your commission is now cleared and ready to withdraw.</p>
    <div style="background:#FFFFFF;border:1px solid #80B0EC;border-radius:16px;padding:20px;margin-bottom:24px;text-align:center;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#0249E1;letter-spacing:1px;text-transform:uppercase;">Now withdrawable</p>
      <p style="margin:0;font-size:30px;font-weight:800;color:#111111;">${naira(amount)}</p>
    </div>
    <p style="font-size:13px;color:#80B0EC;line-height:1.7;margin:0;">Head to your Amplify dashboard to request a payout whenever you're ready.</p>`;
  return registrationShell({ emoji: '✅', tagline: AMPLIFY_TAGLINE, title: 'Your commission is ready', bodyHtml });
}

/** A previously-recorded commission was cancelled (refund / rejection). */
export function commissionCancelledEmail(opts: {
  affiliateName: string;
  eventTitle: string;
  amount: number;
}): string {
  const { affiliateName, eventTitle, amount } = opts;
  const bodyHtml = `
    <h2 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 8px;">A heads-up, ${esc(affiliateName)}.</h2>
    <p style="font-size:14px;color:#80B0EC;line-height:1.7;margin:0 0 24px;">A ticket sale you earned on for <strong>${esc(eventTitle)}</strong> was reversed, so the related commission of ${naira(amount)} has been removed from your balance.</p>
    <p style="font-size:13px;color:#80B0EC;line-height:1.7;margin:0;">It happens — refunds and adjustments are part of the game. Plenty more rewards ahead. Keep going.</p>`;
  return registrationShell({ emoji: '↩️', tagline: AMPLIFY_TAGLINE, title: 'A commission was adjusted', bodyHtml });
}

/** Organizer invites someone to become an affiliate. */
export function affiliateInviteEmail(opts: {
  organizerName: string;
  eventTitle: string;
  commissionLabel: string;
  joinUrl: string;
}): string {
  const { organizerName, eventTitle, commissionLabel, joinUrl } = opts;
  const bodyHtml = `
    <p style="font-size:12px;font-weight:700;color:#0249E1;letter-spacing:1.5px;text-transform:uppercase;margin:0 0 8px;">Invitation from ${esc(organizerName)}</p>
    <h2 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 12px;">Earn by promoting ${esc(eventTitle)}.</h2>
    <p style="font-size:14px;color:#80B0EC;line-height:1.7;margin:0 0 20px;">${esc(organizerName)} would love you to help spread the word for <strong>${esc(eventTitle)}</strong>. Share your link and earn on every ticket you drive.</p>
    <div style="background:#FFFFFF;border:1px solid #80B0EC;border-radius:16px;padding:20px;margin-bottom:28px;text-align:center;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#0249E1;letter-spacing:1px;text-transform:uppercase;">You earn</p>
      <p style="margin:0;font-size:24px;font-weight:800;color:#111111;">${esc(commissionLabel)}</p>
    </div>
    ${ctaButton(joinUrl, 'Accept & start earning →')}`;
  return registrationShell({ emoji: '🤝', tagline: AMPLIFY_TAGLINE, title: 'You are invited to Amplify', bodyHtml });
}

/** Organizer: a new affiliate joined your campaign. */
export function organizerNewAffiliateEmail(opts: {
  organizerName: string;
  affiliateName: string;
  eventTitle: string;
}): string {
  const { organizerName, affiliateName, eventTitle } = opts;
  const bodyHtml = `
    <h2 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 8px;">More reach for ${esc(eventTitle)}, ${esc(organizerName)}.</h2>
    <p style="font-size:14px;color:#80B0EC;line-height:1.7;margin:0 0 24px;"><strong>${esc(affiliateName)}</strong> just joined your affiliate campaign and is ready to start driving ticket sales. Your event's reach just grew.</p>
    <p style="font-size:13px;color:#80B0EC;line-height:1.7;margin:0;">Track your affiliates and their performance from your organizer dashboard.</p>`;
  return registrationShell({ emoji: '📣', tagline: AMPLIFY_TAGLINE, title: 'A new affiliate joined', bodyHtml });
}

/** Organizer: your campaign just made its first affiliate-driven sale. */
export function organizerFirstSaleEmail(opts: {
  organizerName: string;
  affiliateName: string;
  eventTitle: string;
  commission: number;
}): string {
  const { organizerName, affiliateName, eventTitle, commission } = opts;
  const bodyHtml = `
    <h2 style="font-size:22px;font-weight:700;color:#111111;margin:0 0 8px;">Your campaign is working, ${esc(organizerName)}! 🎉</h2>
    <p style="font-size:14px;color:#80B0EC;line-height:1.7;margin:0 0 24px;"><strong>${esc(affiliateName)}</strong> just made the first affiliate sale for <strong>${esc(eventTitle)}</strong>. The flywheel is spinning.</p>
    <div style="background:#FFFFFF;border:1px solid #80B0EC;border-radius:16px;padding:20px;margin-bottom:24px;text-align:center;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#0249E1;letter-spacing:1px;text-transform:uppercase;">Affiliate commission</p>
      <p style="margin:0;font-size:30px;font-weight:800;color:#111111;">${naira(commission)}</p>
    </div>
    <p style="font-size:13px;color:#80B0EC;line-height:1.7;margin:0;">More affiliates, more reach, more tickets. Invite a few more from your dashboard.</p>`;
  return registrationShell({ emoji: '🌟', tagline: AMPLIFY_TAGLINE, title: 'First affiliate sale', bodyHtml });
}
