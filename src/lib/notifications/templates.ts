import { registrationShell } from '@/lib/email';

// Asikko Pulse email templates — warm, premium voice. Orange #FF3D1F accents,
// the KKo mascot footer is baked into registrationShell. Buttons link via
// NEXT_PUBLIC_SITE_URL.

const PULSE_TAGLINE = 'Never Miss the Moments That Matter.';

/**
 * Escape untrusted text before interpolating into email HTML. Organizer update
 * titles/bodies and event titles are user-controlled free text broadcast to many
 * followers, so they must never be able to inject markup. Safe for both text
 * nodes and double-quoted attribute values (escapes <>&"').
 */
function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escape then preserve author line breaks for a multi-line body. */
function escMultiline(value: unknown): string {
  return esc(value).replace(/\r?\n/g, '<br/>');
}

function ctaButton(href: string, label: string): string {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
    <tr><td align="center">
      <a href="${href}" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E62F12);color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;letter-spacing:0.3px;">${label}</a>
    </td></tr>
  </table>`;
}

/** A followed organizer posted an update. */
export function organizerUpdateEmail(opts: {
  organizerName: string;
  title: string;
  body: string;
  ctaUrl: string;
}): string {
  const { organizerName, title, body, ctaUrl } = opts;
  const bodyHtml = `
    <p style="font-size:12px;font-weight:700;color:#FF3D1F;letter-spacing:1.5px;text-transform:uppercase;margin:0 0 8px;">Update from ${esc(organizerName)}</p>
    <h2 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 12px;">${esc(title)}</h2>
    <p style="font-size:14px;color:#7A7570;line-height:1.7;margin:0 0 28px;">${escMultiline(body)}</p>
    ${ctaButton(esc(ctaUrl), 'Open update →')}`;
  return registrationShell({
    emoji: '📣',
    tagline: PULSE_TAGLINE,
    title,
    bodyHtml,
  });
}

/** A followed organizer published a new event. */
export function newEventEmail(opts: {
  organizerName: string;
  eventTitle: string;
  eventDate: string;
  eventUrl: string;
  bannerUrl?: string;
}): string {
  const { organizerName, eventTitle, eventDate, eventUrl, bannerUrl } = opts;
  const bodyHtml = `
    <h2 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">${esc(organizerName)} just dropped something new.</h2>
    <p style="font-size:14px;color:#7A7570;line-height:1.7;margin:0 0 24px;">You follow ${esc(organizerName)} — so you're first to know. Grab your spot before everyone else does.</p>
    <div style="background:#F5F0E8;border:1px solid #E0DAD0;border-radius:16px;padding:20px;margin-bottom:28px;">
      ${bannerUrl ? `<img src="${esc(bannerUrl)}" alt="${esc(eventTitle)}" style="width:100%;height:160px;object-fit:cover;border-radius:8px;margin-bottom:16px;" />` : ''}
      <h3 style="margin:0 0 8px;font-size:18px;font-weight:700;color:#FF3D1F;">${esc(eventTitle)}</h3>
      <p style="margin:0;font-size:13px;color:#7A7570;"><strong>When:</strong> ${esc(eventDate)}</p>
    </div>
    ${ctaButton(esc(eventUrl), 'See the event →')}`;
  return registrationShell({
    emoji: '🎟️',
    tagline: PULSE_TAGLINE,
    title: eventTitle,
    bodyHtml,
  });
}

/** A weekly-ish digest of personalised event recommendations. */
export function recommendationDigestEmail(opts: {
  userName: string;
  events: Array<{
    title: string;
    date: string;
    url: string;
    bannerUrl?: string;
    reason: string;
  }>;
}): string {
  const { userName, events } = opts;
  const cards = events
    .map(
      (e) => `
    <a href="${esc(e.url)}" style="text-decoration:none;display:block;">
      <div style="background:#F5F0E8;border:1px solid #E0DAD0;border-radius:16px;padding:16px;margin-bottom:16px;">
        ${e.bannerUrl ? `<img src="${esc(e.bannerUrl)}" alt="${esc(e.title)}" style="width:100%;height:140px;object-fit:cover;border-radius:8px;margin-bottom:12px;" />` : ''}
        <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#FF3D1F;letter-spacing:1px;text-transform:uppercase;">${esc(e.reason)}</p>
        <h3 style="margin:0 0 4px;font-size:17px;font-weight:700;color:#1A1A1A;">${esc(e.title)}</h3>
        <p style="margin:0;font-size:13px;color:#7A7570;">${esc(e.date)}</p>
      </div>
    </a>`,
    )
    .join('');

  const greeting = userName ? `${esc(userName)}, ` : '';
  const bodyHtml = `
    <h2 style="font-size:22px;font-weight:700;color:#1A1A1A;margin:0 0 8px;">Picked for you, ${greeting}straight from KKo.</h2>
    <p style="font-size:14px;color:#7A7570;line-height:1.7;margin:0 0 24px;">${PULSE_TAGLINE} Here's what's worth your time this week.</p>
    ${cards || `<p style="font-size:14px;color:#7A7570;">Nothing new just yet — check back soon.</p>`}`;
  return registrationShell({
    emoji: '✨',
    tagline: PULSE_TAGLINE,
    title: 'Your weekly picks',
    bodyHtml,
  });
}
