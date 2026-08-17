// Asikko Amplify — product-agnostic referral / affiliate types.
//
// Mirrors the FlexPay engine/adapter split: this module knows only about
// campaigns, affiliates, conversions and money. Ticket-specific logic lives in
// the adapter / callers (keyed off subject_type === 'event_ticket').

export type CommissionType = 'percentage' | 'fixed';

export type ConversionStatus = 'pending' | 'approved' | 'cancelled' | 'flagged';

export type CampaignStatus = 'active' | 'paused' | 'ended';

export type CampaignAffiliateStatus = 'active' | 'removed';

export type InvitationStatus = 'pending' | 'accepted' | 'expired';

/** A per-subject affiliate program. subject_type='event_ticket' => subject_id=event_id. */
export interface ReferralCampaign {
  id: string;
  subject_type: string;
  subject_id: string;
  organizer_id: string;
  commission_type: CommissionType;
  commission_value: number;
  status: CampaignStatus;
  terms: string | null;
  created_at: string;
  updated_at: string;
}

/** An affiliate's membership of a campaign, with their unique codes. */
export interface CampaignAffiliate {
  id: string;
  campaign_id: string;
  affiliate_id: string;
  ref_code: string;
  promo_code: string;
  status: CampaignAffiliateStatus;
  joined_via: 'self' | 'invite';
  created_at: string;
}

/** A sale attributed to an affiliate. */
export interface ReferralConversion {
  id: string;
  campaign_id: string;
  campaign_affiliate_id: string;
  affiliate_id: string;
  transaction_id: string | null;
  buyer_id: string | null;
  ticket_value: number;
  quantity: number;
  commission: number;
  status: ConversionStatus;
  flag_reason: string | null;
  event_end: string | null;
  created_at: string;
  approved_at: string | null;
}

/** Input to recordConversion. ticketValue is the ticket value ONLY (never fees). */
export interface RecordConversionInput {
  /** The affiliate's ref_code OR promo_code. */
  code: string;
  /** The subject id (event id for event_ticket). */
  subjectId: string;
  /** The transaction this conversion attributes to (idempotency key). */
  transactionId: string;
  /** The buyer's profile id (for self-purchase fraud check), or null. */
  buyerId: string | null;
  /** Ticket value only (commission base). */
  ticketValue: number;
  /** Number of tickets (drives fixed-commission math). */
  quantity: number;
  /** When the event ends — drives pending -> approved settlement. */
  eventEnd?: string | null;
}

/** Aggregated affiliate dashboard stats. */
export interface AffiliateStats {
  totalEarnings: number;
  pendingEarnings: number;
  withdrawable: number;
  clicks: number;
  ticketsSold: number;
  conversionRate: number;
  campaignsJoined: number;
}
