/**
 * Server-side Transactpay verification.
 *
 * Transactpay webhooks are unsigned, so a webhook body is only ever a hint: the
 * order must be re-fetched with the secret key before anything is fulfilled.
 * https://transactpay.readme.io/reference/verify-order-1
 */
const VERIFY_URL = "https://payment-api-service.transactpay.ai/payment/order/verify";
const STATUS_SUCCESSFUL = 5;

export interface TransactpayOrder {
  orderReference: string;
  statusId: number;
  status: string;
  totalAmountCharged?: number;
  orderAmount?: number;
  currencyName?: string;
  [key: string]: unknown;
}

/** Fetch the authoritative order. Throws when the gateway can't be reached. */
export async function fetchTransactpayOrder(reference: string): Promise<TransactpayOrder | null> {
  const secret = process.env.TRANSACTPAY_SECRET_KEY;
  if (!secret) throw new Error("TRANSACTPAY_SECRET_KEY is not set.");

  const res = await fetch(VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-key": secret },
    body: JSON.stringify({ reference }),
    cache: "no-store",
  });
  if (res.status >= 500) throw new Error(`Transactpay verify returned ${res.status}`);
  if (!res.ok) return null;
  const json = (await res.json()) as { data?: TransactpayOrder };
  return json.data ?? null;
}

export function isSuccessful(order: TransactpayOrder): boolean {
  return Number(order.statusId) === STATUS_SUCCESSFUL && String(order.status).toLowerCase() === "successful";
}

/** Returns a reason when the payment doesn't cover what we expected, else null. */
export function paymentMismatch(order: TransactpayOrder, expectedAmount: number): string | null {
  const paid = Number(order.totalAmountCharged ?? order.orderAmount);
  if (!Number.isFinite(paid)) return "gateway returned no amount";
  if (order.currencyName && order.currencyName.toUpperCase() !== "NGN") {
    return `unexpected currency ${order.currencyName}`;
  }
  if (paid + 0.01 < expectedAmount) return `paid ${paid}, expected ${expectedAmount}`;
  return null;
}
