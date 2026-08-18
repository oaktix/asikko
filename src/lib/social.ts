/**
 * Asikko's official social media links — single source of truth.
 * Update here and it propagates everywhere (footer, contact, metadata, emails).
 */
export const SOCIAL_LINKS = {
  instagram: "https://www.instagram.com/asikkotickets",
  x: "https://x.com/asikkotickets",
  tiktok: "https://www.tiktok.com/@asikkotickets",
} as const;

/** Twitter/X handle for social-card metadata. */
export const SOCIAL_HANDLE = "@asikkotickets";

/**
 * Inline-HTML social links row for email footers (email-client-safe markup).
 * Use inside transactional email templates that aren't built from registrationShell.
 */
export function socialLinksEmailHtml(): string {
  return `<p style="font-size:11px; color:#A89F8F; margin:8px 0 0;">
                <a href="${SOCIAL_LINKS.instagram}" style="color:#FF3D1F; text-decoration:none; font-weight:600;">Instagram</a>
                &nbsp;·&nbsp;
                <a href="${SOCIAL_LINKS.x}" style="color:#FF3D1F; text-decoration:none; font-weight:600;">X</a>
                &nbsp;·&nbsp;
                <a href="${SOCIAL_LINKS.tiktok}" style="color:#FF3D1F; text-decoration:none; font-weight:600;">TikTok</a>
              </p>`;
}
