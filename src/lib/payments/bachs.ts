import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Bachs API client. https://docs.bachs.io */

const TIMEOUT_MS = 15_000;
const SIGNATURE_TOLERANCE_S = 300;

function config() {
  const key = process.env.BACHS_SECRET_KEY;
  const base = process.env.BACHS_API_BASE;
  if (!key || !base) throw new Error("BACHS_SECRET_KEY and BACHS_API_BASE must be set.");
  return { key, base: base.replace(/\/$/, "") };
}

export interface BachsCheckout {
  checkout_id: string;
  checkout_url: string;
  expires_at: string;
}

/** Bachs only redirects to public addresses, so local development has no return page. */
const isPublic = (url: string) => /^https:\/\//.test(url) && !/^https:\/\/(localhost|127\.)/.test(url);

/** Open a payment for an order the server already priced and saved. */
export async function createCheckout(order: {
  reference: string;
  amount: number;
  email: string | null;
  name: string | null;
  returnUrl: string;
  minutes: number;
}): Promise<BachsCheckout> {
  const { key, base } = config();
  const res = await fetch(`${base}/v1/checkout-sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      // The same order always asks for the same payment, so retries can't open two.
      "Idempotency-Key": order.reference,
    },
    body: JSON.stringify({
      pricing: { currency: "NGN", amount: order.amount.toFixed(2) },
      payment_method_types: ["NGN_BANK_TRANSFER", "NGN_OPAY"],
      reference: order.reference,
      expires_in_minutes: order.minutes,
      ...(order.email ? { customer: { email: order.email, ...(order.name?.trim() ? { name: order.name.trim() } : {}) } } : {}),
      ...(isPublic(order.returnUrl) ? { success_url: order.returnUrl, cancel_url: order.returnUrl } : {}),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.checkout_url) {
    throw new Error(`Bachs checkout failed: ${res.status} ${body?.error_code ?? ""} ${body?.detail ?? ""}`.trim());
  }
  return body as BachsCheckout;
}

/**
 * Check `X-Bachs-Signature-V2: t=...,v1=...` against the raw body. There can be
 * several v1 values while a signing secret is being rotated; any may match.
 */
export function verifySignature(header: string | null, rawBody: string, secret: string, nowMs = Date.now()): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => {
    const at = p.indexOf("=");
    return [p.slice(0, at).trim(), p.slice(at + 1).trim()] as const;
  });
  const timestamp = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!/^\d+$/.test(timestamp) || Math.abs(nowMs / 1000 - Number(timestamp)) > SIGNATURE_TOLERANCE_S) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`, "utf8").digest();
  return parts.some(([k, v]) => {
    if (k !== "v1" || !/^[0-9a-f]{64}$/i.test(v)) return false;
    return timingSafeEqual(expected, Buffer.from(v, "hex"));
  });
}

export interface BachsEvent {
  id: string;
  type: string;
  data: {
    reference?: string | null;
    checkout_id?: string | null;
    charge_id?: string | null;
    status?: string;
    amount?: string;
    currency?: string;
    reason?: string | null;
    [key: string]: unknown;
  };
}

/** Why a successful charge doesn't cover the order, or null when it does. */
export function paymentProblem(data: BachsEvent["data"], tx: { amount: number | string; checkout_id: string | null }): string | null {
  // ACCEPTED means Bachs took something other than the exact amount.
  if (data.status !== "SUCCEEDED" && data.status !== "OVERPAID") return `Payment status is ${data.status}`;
  if (data.currency !== "NGN") return `Paid in ${data.currency}`;
  if (tx.checkout_id && data.checkout_id && tx.checkout_id !== data.checkout_id) return "Paid on a different checkout";
  const paid = Number(data.amount);
  if (!Number.isFinite(paid) || paid + 0.01 < Number(tx.amount)) return `Paid ${data.amount}, expected ${tx.amount}`;
  return null;
}
