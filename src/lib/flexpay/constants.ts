/**
 * Asikko FlexPay — shared constants.
 * Keep product-agnostic values here so the engine stays reusable across
 * tickets, vendor bookings, venues, sponsorships, merch, etc.
 */

/** Minimum first payment, as a fraction of the plan total. */
export const MIN_FIRST_PAYMENT_PCT = 0.3;

/** Refund window — requests must arrive at least this many hours before the deadline. */
export const REFUND_MIN_HOURS_BEFORE = 48;

/** Refund processing fee, as a fraction of the amount paid (deducted from approved refunds). */
export const REFUND_PROCESSING_FEE_PCT = 0.05;

export type PlanStatus =
  | "reserved"
  | "active_installment"
  | "fully_paid"
  | "ticket_issued"
  | "cancelled_incomplete"
  | "refunded";

export type SettlementStatus = "immediate" | "held" | "released";

export type RefundStatus = "pending" | "approved" | "rejected";

/** Plan statuses that still hold reserved inventory / count as "in progress". */
export const IN_PROGRESS_STATUSES: PlanStatus[] = [
  "reserved",
  "active_installment",
  "fully_paid",
];

/** Plan statuses where the buyer has received their ticket. */
export const COMPLETED_STATUSES: PlanStatus[] = ["ticket_issued"];

/** Terminal, non-completed statuses. */
export const CANCELLED_STATUSES: PlanStatus[] = [
  "cancelled_incomplete",
  "refunded",
];

export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = {
  reserved: "Reserved",
  active_installment: "Active Installment",
  fully_paid: "Fully Paid",
  ticket_issued: "Ticket Issued",
  cancelled_incomplete: "Cancelled (Incomplete Payment)",
  refunded: "Refunded",
};
