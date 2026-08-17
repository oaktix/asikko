import { REFUND_PROCESSING_FEE_PCT } from "./constants";

/**
 * FlexPay refund math (pure — safe for client + server).
 *
 * Policy: the first FlexPay payment is a non-refundable reservation deposit (it reserves
 * inventory and is committed to the organizer). A refund therefore returns only the
 * installments paid AFTER the deposit, less payment-processing fees:
 *
 *   refundable = (totalPaid - reservationDeposit) - processingFee
 */
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface RefundBreakdown {
  totalPaid: number;
  deposit: number; // non-refundable reservation deposit (the first installment)
  postDeposit: number; // installments paid after the deposit
  processingFee: number; // fee on the post-deposit amount
  refundable: number; // what the customer gets back
}

export function computeRefundBreakdown(totalPaid: number, deposit: number): RefundBreakdown {
  const tp = round2(Math.max(0, totalPaid));
  const dep = round2(Math.max(0, Math.min(deposit, tp)));
  const postDeposit = round2(Math.max(0, tp - dep));
  const processingFee = round2(postDeposit * REFUND_PROCESSING_FEE_PCT);
  const refundable = round2(Math.max(0, postDeposit - processingFee));
  return { totalPaid: tp, deposit: dep, postDeposit, processingFee, refundable };
}
