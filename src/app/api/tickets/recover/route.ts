import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { findUserIdByEmail } from "@/lib/admin/users";
import { sendEmail, registrationShell, organizerMessageHtml } from "@/lib/email";

/**
 * Ticket recovery — event-scoped.
 *
 * Buyer picks ONE event + the email they paid with; we re-send every active
 * ticket for that event to that email. Scoped per-event so a buyer registered
 * for many events receives one focused email, not their entire history.
 *
 * Responses are HONEST about outcomes so buyers can self-correct:
 *   { ok:true, found:true,  delivered:true  } → sent
 *   { ok:true, found:true,  delivered:false } → tickets exist but email failed
 *   { ok:true, found:false }                 → nothing matched (inline guidance)
 * Tickets themselves are never rendered on-page — only emailed.
 */

// ── naive in-memory rate limiter (per instance) ─────────────────────────────
const hits = new Map<string, number[]>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_HITS = 5;

function allow(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_HITS) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";

interface RecoveryTicket {
  id: string;
  ticket_ref: string | null;
  unique_code: string | null;
  holder_name: string | null;
  status: string | null;
  ticket_type: { name?: string } | null;
  events: { title: string; start_date: string | null; custom_message: string | null } | null;
  order: { order_number: string | null } | null;
}

export async function POST(req: Request) {
  let body: { eventId?: string; email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const eventId = String(body.eventId ?? "").trim();

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (!UUID_RE.test(eventId)) {
    return NextResponse.json({ error: "Choose the event you bought tickets for." }, { status: 400 });
  }

  // Rate-limit per email+IP so this can't be abused as an email-bombing vector.
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  if (!allow(`${email}|${ip}`)) {
    return NextResponse.json(
      { error: "Too many recovery attempts. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  const admin = adminSupabase();

  // Resolve the buyer's auth id when the email belongs to an account, so we
  // also catch legacy tickets that pre-date the holder_email column.
  const uid = await findUserIdByEmail(email);

  // Buyer match OR holder match (covers multi-holder orders and guest checkout).
  const ownerFilter = uid
    ? `buyer_id.eq.${uid},holder_email.ilike.${email}`
    : `holder_email.ilike.${email}`;

  const { data: tk, error } = await admin
    .from("tickets")
    .select(`
      id,
      ticket_ref,
      unique_code,
      holder_name,
      status,
      ticket_type,
      events:event_id (
        title,
        start_date,
        custom_message
      ),
      order:order_id (
        order_number
      )
    `)
    .eq("event_id", eventId)
    .in("status", ["active", "used"])
    .or(ownerFilter)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("Ticket recovery lookup failed:", error.message);
    return NextResponse.json(
      { error: "Something went wrong on our side. Please try again." },
      { status: 500 }
    );
  }

  const rows = (tk ?? []) as unknown as RecoveryTicket[];

  if (rows.length === 0) {
    return NextResponse.json({ ok: true, found: false });
  }

  const eventTitle = rows[0].events?.title ?? "your event";
  const eventDate = rows[0].events?.start_date
    ? new Date(rows[0].events.start_date).toLocaleString("en-NG", { timeZone: "Africa/Lagos",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Date on your ticket";

  const ticketBlocks = rows
    .map((t) => {
      const ref = t.ticket_ref || t.unique_code || "—";
      const tier = t.ticket_type?.name || "General Admission";
      const holder = t.holder_name || "Guest";
      return `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #eee8dc;">
            <div style="font-size:14px;font-weight:700;color:#1a1a1a;">${tier}</div>
            <div style="font-size:13px;color:#666;margin-top:2px;">Holder: ${holder}</div>
            <div style="font-size:12px;color:#999;margin-top:4px;font-family:monospace;">Ref: ${ref}</div>
          </td>
        </tr>`;
    })
    .join("");

  const orderNumber = rows.find((t) => t.order?.order_number)?.order?.order_number ?? null;

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">
      Good news — your tickets for <strong>${eventTitle}</strong> are right here, safe and sound.
    </p>
    <p style="margin:0 0 18px;font-size:14px;color:#666;">
      ${eventDate}${orderNumber ? ` &nbsp;·&nbsp; Order <span style="font-family:monospace;">${orderNumber}</span>` : ""}
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${ticketBlocks}</table>
    ${organizerMessageHtml(rows[0].events?.custom_message)}
    <p style="margin:22px 0 10px;font-size:13px;color:#666;">
      Show the reference above at the gate, or open your tickets in the app:
    </p>
    <a href="${SITE_URL}/dashboard/tickets"
       style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#FF3D1F,#E02C10);color:#F5F0E8;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;">
      Open My Tickets →
    </a>
    ${
      uid
        ? ""
        : `<p style="margin:18px 0 0;font-size:12px;color:#999;">
             Tip: you checked out as a guest. Create an ASIKKO account with this same email (${email}) and your tickets will be waiting inside.
           </p>`
    }
    <p style="margin:16px 0 0;font-size:12px;color:#999;">
      Didn't expect this email? Someone may have typed your address by mistake — you can safely ignore it.
    </p>`;

  let delivered = false;
  try {
    delivered = await sendEmail(
      email,
      `Your ASIKKO tickets for ${eventTitle}`,
      registrationShell({
        emoji: "🎟️",
        tagline: "Ticket recovery",
        title: "Found them!",
        bodyHtml,
      })
    );
  } catch {
    delivered = false;
  }

  return NextResponse.json({ ok: true, found: true, delivered });
}
