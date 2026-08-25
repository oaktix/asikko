/**
 * Asikko Orders — purchaser vs holder email split (issue #8).
 *
 * A single purchase can have many holders (the buyer may gift / assign tickets
 * to other people). We split the post-issuance email into two distinct shapes:
 *
 *   1. sendPurchaserReceipt — ONE email to the person who PAID. It is a
 *      receipt / invoice / order summary: order number, event, line items,
 *      totals + fees, ticket count. It deliberately carries NO QR codes — the
 *      payer is not necessarily an attendee.
 *
 *   2. sendHolderTickets — ONE email per distinct holder, carrying ONLY that
 *      holder's QR ticket(s) (img = qr_code_url, ticket_ref + type), a
 *      calendar / venue line, and — when that holder's account was just
 *      auto-created — the login credentials block. Holder emails NEVER show
 *      prices or fees.
 *
 * Both helpers are fully defensive: they wrap everything in try/catch, never
 * throw, and skip silently when `to` is missing. They reuse `registrationShell`
 * for layout so they inherit the KKo mascot footer + graceful degradation when
 * RESEND_API_KEY is absent (sendEmail already swallows that case).
 */
import { sendEmail, registrationShell, TICKETS_EMAIL, organizerMessageHtml } from "@/lib/email";

const PRIMARY = "#FF3D1F";
const SECONDARY = "#7A7570";
const WHITE = "#F5F0E8";
const TEXT = "#111111";
const SUCCESS = "#3D6B4A";
const ALERT = "#E02C10";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";

/** ------------------------------------------------------------------ */
/** Purchaser receipt — order summary. NO QR codes, NO ticket QR.       */
/** ------------------------------------------------------------------ */
export interface ReceiptLineItem {
  /** Human label, e.g. ticket type name. */
  name: string;
  /** Quantity for this line (defaults to 1 when omitted). */
  quantity?: number;
  /** Total amount for this line in NGN. */
  amount: number;
}

export async function sendPurchaserReceipt(opts: {
  to?: string | null;
  purchaserName?: string | null;
  orderNumber?: string | null;
  eventTitle: string;
  eventDate?: string | null;
  lineItems?: ReceiptLineItem[];
  subtotal?: number | null;
  discount?: number | null;
  platformFee?: number | null;
  total: number;
  ticketCount: number;
}): Promise<void> {
  try {
    const {
      to,
      purchaserName,
      orderNumber,
      eventTitle,
      eventDate,
      lineItems,
      subtotal,
      discount,
      platformFee,
      total,
      ticketCount,
    } = opts;

    if (!to) return;

    const fmt = (n: number) => `₦${Number(n || 0).toLocaleString()}`;
    const greetingName = purchaserName && purchaserName.trim() ? purchaserName.trim() : "there";
    const ticketWord = ticketCount === 1 ? "ticket" : "tickets";

    const lineRows = (lineItems ?? [])
      .map((li) => {
        const qty = li.quantity && li.quantity > 0 ? li.quantity : 1;
        const label = qty > 1 ? `${li.name} × ${qty}` : li.name;
        return `
        <tr>
          <td style="padding:8px 0; font-size:13px; color:#111111;">${label}</td>
          <td style="padding:8px 0; font-size:13px; color:#111111; text-align:right; font-weight:600;">${fmt(li.amount)}</td>
        </tr>`;
      })
      .join("");

    const subtotalRow =
      subtotal !== null && subtotal !== undefined
        ? `
        <tr>
          <td style="padding:6px 0; font-size:13px; color:#7A7570;">Subtotal</td>
          <td style="padding:6px 0; font-size:13px; color:#7A7570; text-align:right;">${fmt(subtotal)}</td>
        </tr>`
        : "";

    const discountRow =
      discount && discount > 0
        ? `
        <tr>
          <td style="padding:6px 0; font-size:13px; color:#3D6B4A;">Discount</td>
          <td style="padding:6px 0; font-size:13px; color:#3D6B4A; text-align:right;">−${fmt(discount)}</td>
        </tr>`
        : "";

    const feeRow =
      platformFee && platformFee > 0
        ? `
        <tr>
          <td style="padding:6px 0; font-size:13px; color:#7A7570;">Service fee</td>
          <td style="padding:6px 0; font-size:13px; color:#7A7570; text-align:right;">${fmt(platformFee)}</td>
        </tr>`
        : "";

    const eventMetaRows = `
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Event:</strong> ${eventTitle}</td></tr>
        ${eventDate ? `<tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Date:</strong> ${eventDate}</td></tr>` : ""}
        ${orderNumber ? `<tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Order:</strong> <span style="font-family:monospace; color:#FF3D1F; font-weight:700;">${orderNumber}</span></td></tr>` : ""}`;

    const body = `
      <h2 style="font-size:22px; font-weight:700; color:#111111; margin:0 0 8px 0;">Thanks, ${greetingName}! 🎉</h2>
      <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
        Your order is confirmed. Here's your receipt for ${ticketCount} ${ticketWord} to <strong style="color:#111111;">${eventTitle}</strong>.
        ${ticketCount > 1 ? "Each ticket holder gets their own QR ticket by email." : "Your QR ticket is on its way in a separate email."}
      </p>

      <!-- Order summary card -->
      <div style="background:#F5F0E8; border:1px solid #7A7570; border-radius:16px; padding:20px; margin-bottom:24px;">
        <table width="100%" cellpadding="0" cellspacing="0">
          ${eventMetaRows}
        </table>
      </div>

      <!-- Receipt card -->
      <div style="background:#F5F0E8; border:1px solid #7A7570; border-radius:16px; padding:20px; margin-bottom:8px;">
        <p style="margin:0 0 12px 0; font-size:11px; font-weight:700; color:#7A7570; letter-spacing:1px; text-transform:uppercase;">Receipt</p>
        <table width="100%" cellpadding="0" cellspacing="0">
          ${lineRows}
          ${lineRows ? `<tr><td colspan="2" style="padding:6px 0;"><div style="height:1px; background:#7A7570;"></div></td></tr>` : ""}
          ${subtotalRow}
          ${discountRow}
          ${feeRow}
          <tr><td colspan="2" style="padding:6px 0;"><div style="height:1px; background:#7A7570;"></div></td></tr>
          <tr>
            <td style="padding:8px 0 0; font-size:15px; color:#111111; font-weight:700;">Total paid</td>
            <td style="padding:8px 0 0; font-size:15px; color:#FF3D1F; text-align:right; font-weight:800;">${fmt(total)}</td>
          </tr>
        </table>
      </div>

      <p style="font-size:12px; color:#7A7570; line-height:1.6; margin:20px 0 0; text-align:center;">
        Keep this email as your proof of purchase. Manage your orders anytime at
        <a href="${SITE_URL}/dashboard" style="color:#FF3D1F; text-decoration:none; font-weight:600;">your dashboard</a>.
      </p>`;

    const subject = orderNumber
      ? `Receipt for ${eventTitle} — ${orderNumber}`
      : `Receipt for ${eventTitle}`;

    await sendEmail(
      to,
      subject,
      registrationShell({
        emoji: "🧾",
        tagline: "Order Confirmed",
        title: "Your Receipt",
        bodyHtml: body,
      }),
    );
  } catch (err) {
    console.error("sendPurchaserReceipt failed (non-fatal):", err);
  }
}

/** ------------------------------------------------------------------ */
/** Holder tickets — QR ticket(s) for ONE holder. NEVER show prices.    */
/** ------------------------------------------------------------------ */
export interface HolderTicket {
  ticket_ref?: string | null;
  unique_code?: string | null;
  qr_code_url?: string | null;
  ticket_type_name?: string | null;
}

export async function sendHolderTickets(opts: {
  to?: string | null;
  holderName?: string | null;
  eventTitle: string;
  eventDate?: string | null;
  eventVenue?: string | null;
  orderNumber?: string | null;
  tickets: HolderTicket[];
  credentials?: { email: string; password: string } | null;
  customMessage?: string | null;
}): Promise<void> {
  try {
    const {
      to,
      holderName,
      eventTitle,
      eventDate,
      eventVenue,
      orderNumber,
      tickets,
      credentials,
      customMessage,
    } = opts;

    if (!to) return;
    if (!Array.isArray(tickets) || tickets.length === 0) return;

    const greetingName = holderName && holderName.trim() ? holderName.trim() : "there";
    const count = tickets.length;
    const ticketWord = count === 1 ? "ticket" : "tickets";

    // Per-ticket QR cards. No prices — ever.
    let ticketsHtml = "";
    for (const t of tickets) {
      const typeName = t.ticket_type_name || "Ticket";
      const ref = t.ticket_ref || t.unique_code || "";
      ticketsHtml += `
        <div style="background:#F5F0E8; border:1px solid #7A7570; border-radius:16px; padding:24px; margin-bottom:20px; box-shadow:0 4px 12px rgba(0,0,0,0.02); text-align:center;">
          <p style="margin:0 0 4px 0; font-size:11px; font-weight:700; color:#7A7570; letter-spacing:1px; text-transform:uppercase;">${typeName}</p>
          ${ref ? `<p style="margin:0 0 16px 0; font-size:16px; font-weight:700; color:#FF3D1F; font-family:monospace;">${ref}</p>` : ""}
          ${
            t.qr_code_url
              ? `<div style="margin:16px auto; width:200px; height:200px; text-align:center;">
                   <img src="${t.qr_code_url}" alt="Ticket QR Code" style="width:200px; height:200px; border-radius:8px;" />
                 </div>`
              : ""
          }
          <p style="margin:12px 0 0 0; font-size:12px; color:#7A7570;">Scan this QR code at the entrance for verification.</p>
        </div>`;
    }

    const credentialsBlock = credentials
      ? `
      <div style="background:#F5F0E8; border:1px solid #7A7570; border-radius:16px; padding:20px; margin-bottom:32px;">
        <h4 style="margin:0 0 6px 0; font-size:14px; font-weight:700; color:#3D6B4A;">Your ASIKKO Account Is Ready! 🔑</h4>
        <p style="margin:0 0 12px 0; font-size:13px; color:#7A7570; line-height:1.5;">
          We have automatically set up a customer account for you to track this ticket and any future event bookings.
        </p>
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8; border-radius:12px; border:1px solid #7A7570; padding:12px; margin-top:8px;">
          <tr>
            <td style="font-size:12px; color:#7A7570; padding:4px 0;"><strong>Sign In URL:</strong> <a href="${SITE_URL}/login" style="color:#FF3D1F; font-weight:bold; text-decoration:underline;">asikko.com/login</a></td>
          </tr>
          <tr>
            <td style="font-size:12px; color:#7A7570; padding:4px 0;"><strong>Username:</strong> ${credentials.email}</td>
          </tr>
          <tr>
            <td style="font-size:12px; color:#7A7570; padding:4px 0;"><strong>Password:</strong> <span style="font-family:monospace; background:#F5F0E8; border:1px solid #7A7570; padding:2px 8px; border-radius:6px; font-weight:bold; color:#FF3D1F; font-size:13px;">${credentials.password}</span></td>
          </tr>
        </table>
        <p style="margin:12px 0 0 0; font-size:11px; color:#7A7570; font-style:italic;">
          We recommend logging in and changing your password in your settings profile as soon as possible.
        </p>
      </div>`
      : "";

    const eventMetaRows = `
        <tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Event:</strong> ${eventTitle}</td></tr>
        ${eventDate ? `<tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Date:</strong> ${eventDate}</td></tr>` : ""}
        ${eventVenue ? `<tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Venue:</strong> ${eventVenue}</td></tr>` : ""}
        ${orderNumber ? `<tr><td style="padding:4px 0; font-size:13px; color:#7A7570;"><strong style="color:#111111;">Order:</strong> <span style="font-family:monospace; color:#FF3D1F; font-weight:700;">${orderNumber}</span></td></tr>` : ""}`;

    const body = `
      <h2 style="font-size:22px; font-weight:700; color:#111111; margin:0 0 8px 0;">You're in, ${greetingName}! 🎟️</h2>
      <p style="font-size:14px; color:#7A7570; line-height:1.6; margin:0 0 28px 0;">
        Here ${count === 1 ? "is your ticket" : `are your ${count} tickets`} for <strong style="color:#111111;">${eventTitle}</strong>.
        Keep this email safe and present the QR ${count === 1 ? "code" : "codes"} at the gate.
      </p>

      ${credentialsBlock}

      <!-- Event details card -->
      <div style="background:#F5F0E8; border:1px solid #7A7570; border-radius:16px; padding:20px; margin-bottom:32px;">
        <table width="100%" cellpadding="0" cellspacing="0">
          ${eventMetaRows}
        </table>
      </div>

      ${organizerMessageHtml(customMessage)}

      <h4 style="font-size:14px; font-weight:700; color:#111111; margin:0 0 16px 0; text-transform:uppercase; letter-spacing:0.5px;">Your ${ticketWord} (${count})</h4>

      ${ticketsHtml}`;

    const subject =
      count === 1
        ? `Your ticket for ${eventTitle} 🎟️`
        : `Your ${count} tickets for ${eventTitle} 🎟️`;

    await sendEmail(
      to,
      subject,
      registrationShell({
        emoji: "🎟️",
        tagline: "Your Tickets",
        title: "Your Tickets",
        bodyHtml: body,
      }),
      undefined,
      { from: TICKETS_EMAIL },
    );
  } catch (err) {
    console.error("sendHolderTickets failed (non-fatal):", err);
  }
}

/** ------------------------------------------------------------------ */
/** Grouping helper — group issued tickets by distinct holder.          */
/** ------------------------------------------------------------------ */
export interface IssuedHolderTicket {
  holder_id?: string | null;
  holder_name?: string | null;
  holder_email?: string | null;
  ticket_ref?: string | null;
  unique_code?: string | null;
  qr_code_url?: string | null;
  ticket_type_name?: string | null;
}

export interface HolderGroup {
  /** Stable key used for grouping (lower-cased email, else holder_id, else "purchaser"). */
  key: string;
  to: string | null;
  holderName: string | null;
  tickets: HolderTicket[];
}

/**
 * Group a flat list of issued tickets by distinct holder. The grouping key is,
 * in order of preference: lower-cased holder_email, then holder_id, then a
 * shared "purchaser" bucket (so name-only / buyer-default tickets collapse into
 * one email to the purchaser). `purchaser` supplies the fallback recipient for
 * that bucket.
 */
export function groupTicketsByHolder(
  tickets: IssuedHolderTicket[],
  purchaser: { id: string | null; name: string | null; email: string | null },
): HolderGroup[] {
  const groups = new Map<string, HolderGroup>();

  for (const t of tickets) {
    const email = t.holder_email && t.holder_email.trim() ? t.holder_email.trim() : null;
    const holderId = t.holder_id && t.holder_id.trim() ? t.holder_id.trim() : null;

    // Determine the grouping key + recipient.
    let key: string;
    let to: string | null;
    let holderName: string | null;

    const isPurchaserById = holderId && purchaser.id && holderId === purchaser.id;
    const isPurchaserByEmail =
      email && purchaser.email && email.toLowerCase() === purchaser.email.toLowerCase();

    if (email) {
      key = `email:${email.toLowerCase()}`;
      to = email;
      holderName = t.holder_name ?? null;
    } else if (holderId) {
      // No holder email on the ticket — if it's the purchaser, fall back to the
      // purchaser email; otherwise we have no address to send to.
      if (isPurchaserById) {
        key = "purchaser";
        to = purchaser.email;
        holderName = t.holder_name ?? purchaser.name ?? null;
      } else {
        key = `id:${holderId}`;
        to = null;
        holderName = t.holder_name ?? null;
      }
    } else {
      // Name-only / buyer default → the purchaser bucket.
      key = "purchaser";
      to = purchaser.email;
      holderName = t.holder_name ?? purchaser.name ?? null;
    }

    // Collapse holders that resolve to the purchaser into the shared bucket so we
    // don't double-email them (receipt + ticket is fine; two ticket emails is not).
    if (isPurchaserByEmail || isPurchaserById) {
      key = "purchaser";
      to = purchaser.email ?? to;
      holderName = holderName ?? purchaser.name ?? null;
    }

    const existing = groups.get(key);
    const ticketEntry: HolderTicket = {
      ticket_ref: t.ticket_ref ?? null,
      unique_code: t.unique_code ?? null,
      qr_code_url: t.qr_code_url ?? null,
      ticket_type_name: t.ticket_type_name ?? null,
    };

    if (existing) {
      existing.tickets.push(ticketEntry);
      if (!existing.holderName && holderName) existing.holderName = holderName;
      if (!existing.to && to) existing.to = to;
    } else {
      groups.set(key, { key, to, holderName, tickets: [ticketEntry] });
    }
  }

  return Array.from(groups.values());
}
