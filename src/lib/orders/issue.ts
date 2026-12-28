/**
 * Asikko Orders — order issuance + ticket-holder helpers (issue #8).
 *
 * Product-agnostic glue that wraps every purchase in ONE `orders` row and
 * resolves the per-ticket holder. Wired into the three ticket-issuance paths:
 *   1. the Transactpay webhook (normal, non-FlexPay purchases),
 *   2. the free-checkout route,
 *   3. the FlexPay ticket adapter (on plan completion).
 *
 * Design rules:
 *   - createOrder NEVER throws. On any error it logs and returns null so callers
 *     still issue tickets (a separate backfill reconciles orphaned tickets).
 *   - Holder always falls back to the purchaser when no assignment is given, so
 *     legacy / no-assignment purchases behave exactly as before — they are just
 *     now linked to an order.
 */
import QRCode from "qrcode";
import { randomInt, randomUUID } from "crypto";
import { findUserIdByEmail } from "@/lib/admin/users";

/**
 * The codebase uses loosely-typed service-role Supabase clients (no generated
 * `Database` generic), created via `adminSupabase()` or an inline
 * `createClient(url, key)`. Accept any client shape here so callers can pass
 * their existing client without generic-mismatch friction.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = any;

/** A single ticket holder assignment supplied at checkout. */
export type Assignment = {
  self?: boolean;
  holder_name?: string;
  holder_email?: string;
  holder_user_id?: string;
  registration?: Record<string, unknown>;
};

/** The buyer used as the default holder when no assignment info is present. */
export type Purchaser = {
  id: string | null;
  name: string | null;
  email: string | null;
};

export type CreateOrderInput = {
  purchaserId: string | null;
  eventId: string | null;
  reference: string | null;
  status: "pending" | "paid" | "failed" | "refunded" | "partially_refunded";
  settlementStatus: "immediate" | "held" | "released";
  subtotal: number;
  discountAmount: number;
  platformFee: number;
  total: number;
  vendorNet: number;
  quantity: number;
  couponCode?: string | null;
  paymentPlanId?: string | null;
  metadata?: Record<string, unknown>;
};

const CODE_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const QR_BUCKET = "qr-codes";

/** N cryptographically-random uppercase base36 characters. */
function randomCode(len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_CHARS[randomInt(0, CODE_CHARS.length)];
  return out;
}

/**
 * Human-facing ticket reference: "ASK-TKT-XXXXXXXX" — 8 crypto-random base36
 * chars (~2.8e12 space). Uniqueness is additionally enforced at insert time by
 * `issueTicket`, which regenerates on a unique-violation.
 */
export function genTicketRef(): string {
  return `ASK-TKT-${randomCode(8)}`;
}

/**
 * QR scan code: "ASK-XXXXXXXXXXXXXX" — 14 crypto-random base36 chars
 * (~6e21 space). Stored on the ticket (`unique_code`) and embedded in the QR
 * payload; matched on scan. Collision-checked at insert by `issueTicket`.
 *
 * Uses the "ASK-" brand prefix. (Legacy tickets used "OAK-"; they remain valid
 * because their QR encodes their own stored code — the verify route matches the
 * exact `unique_code`, never a prefix.)
 */
export function genUniqueCode(): string {
  return `ASK-${randomCode(14)}`;
}

/** Generate a door code and store its QR image under an unguessable name. */
export async function createTicketCode(
  admin: AdminClient,
  eventId: string,
  bucket: string = QR_BUCKET,
): Promise<{ uniqueCode: string; qrCodeUrl: string }> {
  const uniqueCode = genUniqueCode();
  const qrBuffer = await QRCode.toBuffer(JSON.stringify({ code: uniqueCode, event_id: eventId }), { width: 400 });
  // The file name must never reveal the door code.
  const fileName = `${randomUUID()}.png`;
  const { error } = await admin.storage
    .from(bucket)
    .upload(fileName, qrBuffer, { contentType: "image/png" });
  if (error) {
    console.warn("QR upload failed, falling back to a data URL:", error.message);
    return { uniqueCode, qrCodeUrl: `data:image/png;base64,${qrBuffer.toString("base64")}` };
  }
  return { uniqueCode, qrCodeUrl: admin.storage.from(bucket).getPublicUrl(fileName).data.publicUrl };
}

/**
 * Issue ONE ticket row with collision-safe codes. Generates unique_code +
 * ticket_ref, builds + uploads the QR image, then inserts the row — retrying
 * with FRESH codes (and a fresh QR) on a Postgres unique-violation (23505) so a
 * code collision can never silently drop a ticket. Returns the codes + public
 * QR URL on success, or null on a non-recoverable error (the caller logs and
 * continues). NEVER throws.
 *
 * `row` must contain every ticket column EXCEPT unique_code / qr_code_url /
 * ticket_ref (those are generated here).
 */
export async function issueTicket(
  admin: AdminClient,
  params: { eventId: string; row: Record<string, unknown>; bucket?: string; maxAttempts?: number },
): Promise<{ uniqueCode: string; ticketRef: string; qrCodeUrl: string } | null> {
  const bucket = params.bucket ?? QR_BUCKET;
  const maxAttempts = Math.max(1, params.maxAttempts ?? 5);
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const ticketRef = genTicketRef();
    try {
      const { uniqueCode, qrCodeUrl } = await createTicketCode(admin, params.eventId, bucket);

      const { error: insErr } = await admin
        .from("tickets")
        .insert({ ...params.row, unique_code: uniqueCode, qr_code_url: qrCodeUrl, ticket_ref: ticketRef });

      if (!insErr) return { uniqueCode, ticketRef, qrCodeUrl };

      // Postgres unique_violation on unique_code or ticket_ref → regenerate + retry.
      if ((insErr as { code?: string })?.code === "23505") {
        console.warn(`issueTicket: unique-code collision on attempt ${attempt}; regenerating`);
        continue;
      }
      console.error("issueTicket: ticket insert failed:", insErr);
      return null;
    } catch (err) {
      console.error("issueTicket: unexpected error (returning null):", err);
      return null;
    }
  }
  console.error("issueTicket: exhausted retries after repeated unique-code collisions");
  return null;
}

/** Coerce one raw element into a clean Assignment (drops unknown / invalid shapes). */
function coerceAssignment(raw: unknown): Assignment {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const a: Assignment = {};
  if (typeof r.self === "boolean") a.self = r.self;
  if (typeof r.holder_name === "string") a.holder_name = r.holder_name;
  if (typeof r.holder_email === "string") a.holder_email = r.holder_email;
  if (typeof r.holder_user_id === "string") a.holder_user_id = r.holder_user_id;
  if (r.registration && typeof r.registration === "object") {
    a.registration = r.registration as Record<string, unknown>;
  }
  return a;
}

/**
 * Normalize a raw assignments value into an array of EXACTLY `quantity` entries.
 * Pads with empty assignments (=> holder defaults to purchaser) and truncates
 * any overflow. Invalid input yields an all-empty array.
 */
export function normalizeAssignments(raw: unknown, quantity: number): Assignment[] {
  const qty = Math.max(0, Math.floor(Number(quantity) || 0));
  const src = Array.isArray(raw) ? raw : [];
  const out: Assignment[] = [];
  for (let i = 0; i < qty; i++) {
    out.push(coerceAssignment(src[i]));
  }
  return out;
}

/**
 * Create ONE order row for a purchase. Allocates the order number via the
 * `next_order_number` RPC, inserts the row, and returns { id, order_number }.
 * NEVER throws — on any failure it logs and returns null so the caller can
 * still issue tickets (with order_id null) and a backfill reconciles later.
 */
export async function createOrder(
  admin: AdminClient,
  input: CreateOrderInput,
): Promise<{ id: string; order_number: string } | null> {
  try {
    const { data: orderNumber, error: rpcError } = await admin.rpc("next_order_number");
    if (rpcError || !orderNumber) {
      console.error("createOrder: next_order_number RPC failed:", rpcError);
      return null;
    }

    const { data, error } = await admin
      .from("orders")
      .insert({
        order_number: orderNumber as unknown as string,
        purchaser_id: input.purchaserId ?? null,
        event_id: input.eventId ?? null,
        status: input.status,
        settlement_status: input.settlementStatus,
        subtotal: input.subtotal,
        discount_amount: input.discountAmount,
        platform_fee: input.platformFee,
        total: input.total,
        vendor_net: input.vendorNet,
        quantity: input.quantity,
        coupon_code: input.couponCode ?? null,
        payment_plan_id: input.paymentPlanId ?? null,
        reference: input.reference ?? null,
        metadata: input.metadata ?? {},
      })
      .select("id, order_number")
      .single();

    if (error || !data) {
      console.error("createOrder: orders insert failed:", error);
      return null;
    }

    return { id: data.id as string, order_number: data.order_number as string };
  } catch (err) {
    console.error("createOrder: unexpected error (returning null):", err);
    return null;
  }
}

/**
 * Resolve the holder for one ticket from its assignment, always falling back to
 * the purchaser. Resolution order:
 *   1. assignment.holder_user_id present  → use it as holder_id.
 *   2. assignment.holder_email present    → look up an existing profile by email
 *                                           (case-insensitive) to set holder_id;
 *                                           otherwise holder_id null with the
 *                                           provided name/email.
 *   3. otherwise (or self === true)       → default to the purchaser.
 */
export async function resolveHolder(
  admin: AdminClient,
  assignment: Assignment | undefined,
  purchaser: Purchaser,
): Promise<{ holder_id: string | null; holder_name: string | null; holder_email: string | null }> {
  const purchaserHolder = {
    holder_id: purchaser.id,
    holder_name: purchaser.name,
    holder_email: purchaser.email,
  };

  // No assignment, explicit self, or no holder info → buyer is the holder.
  if (!assignment || assignment.self === true) return purchaserHolder;

  const hasUserId = typeof assignment.holder_user_id === "string" && assignment.holder_user_id.trim() !== "";
  const hasEmail = typeof assignment.holder_email === "string" && assignment.holder_email.trim() !== "";
  const name = typeof assignment.holder_name === "string" && assignment.holder_name.trim() !== ""
    ? assignment.holder_name.trim()
    : null;

  // Explicit user id wins. Try to enrich the name from the profile
  // (profiles has no email column — the caller supplies the email).
  if (hasUserId) {
    const holderId = assignment.holder_user_id!.trim();
    try {
      const { data: profile } = await admin
        .from("profiles")
        .select("full_name")
        .eq("id", holderId)
        .maybeSingle();
      return {
        holder_id: holderId,
        holder_name: name ?? (profile?.full_name as string | null) ?? null,
        holder_email: hasEmail ? assignment.holder_email!.trim() : null,
      };
    } catch {
      return {
        holder_id: holderId,
        holder_name: name,
        holder_email: hasEmail ? assignment.holder_email!.trim() : null,
      };
    }
  }

  // Email-only assignment → resolve the holder's auth id from the email.
  // (profiles has NO email column — querying it always failed and silently
  // left holder_id null, breaking the "Holder reads assigned tickets" policy.)
  if (hasEmail) {
    const email = assignment.holder_email!.trim();
    try {
      const uid = await findUserIdByEmail(email);
      return {
        holder_id: uid,
        holder_name: name,
        holder_email: email,
      };
    } catch {
      return { holder_id: null, holder_name: name, holder_email: email };
    }
  }

  // Name-only (no id/email) — keep the name but anchor ownership to the buyer.
  if (name) {
    return { holder_id: purchaser.id, holder_name: name, holder_email: purchaser.email };
  }

  // Nothing usable → buyer is the holder.
  return purchaserHolder;
}
