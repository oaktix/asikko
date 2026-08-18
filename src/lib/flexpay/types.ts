import type { PlanStatus, SettlementStatus, RefundStatus } from "./constants";

/** Product-specific data carried on a plan without polluting the engine schema. */
export interface PlanMetadata {
  ticket_type_name?: string;
  quantity?: number;
  event_slug?: string;
  event_title?: string;
  event_banner?: string | null;
  buyer_email?: string;
  [key: string]: unknown;
}

export interface PaymentPlan {
  id: string;
  user_id: string;
  beneficiary_id: string | null;
  subject_type: string;
  subject_id: string;
  currency: string;
  total_amount: number;
  platform_fee_total: number;
  organizer_net_total: number;
  amount_paid: number;
  min_first_payment: number;
  status: PlanStatus;
  deadline: string;
  terms_accepted_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  metadata: PlanMetadata;
  created_at: string;
  updated_at: string;
}

export interface PaymentPlanInstallment {
  id: string;
  plan_id: string;
  amount: number;
  platform_fee_portion: number;
  organizer_portion: number;
  transaction_id: string | null;
  reference: string | null;
  gateway_response: Record<string, unknown>;
  settlement_status: SettlementStatus;
  released_at: string | null;
  paid_at: string | null;
  created_at: string;
  paid_by_user_id: string | null;
  paid_by_name: string | null;
  paid_by_email: string | null;
}

export interface FlexPayRefundRequest {
  id: string;
  plan_id: string;
  user_id: string;
  status: RefundStatus;
  amount_requested: number;
  reservation_deposit: number | null;
  processing_fee: number;
  amount_approved: number | null;
  bank_name: string | null;
  account_number: string | null;
  account_name: string | null;
  admin_notes: string | null;
  refund_reference: string | null;
  processed_by: string | null;
  created_at: string;
  processed_at: string | null;
}

export interface PlanProgress {
  percent: number; // 0–100, rounded
  remaining: number;
  paid: number;
  total: number;
  isComplete: boolean;
}
