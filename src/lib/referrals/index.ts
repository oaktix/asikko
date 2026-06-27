// Asikko Amplify — public referral / affiliate engine surface.

export type {
  CommissionType,
  ConversionStatus,
  CampaignStatus,
  CampaignAffiliateStatus,
  InvitationStatus,
  ReferralCampaign,
  CampaignAffiliate,
  ReferralConversion,
  RecordConversionInput,
  AffiliateStats,
} from './types';

export {
  round2,
  computeCommission,
  generateCodes,
  recordConversion,
  cancelConversionByTransaction,
  settleEndedCampaignConversions,
  getAffiliateStats,
} from './engine';

export {
  campaignJoinedEmail,
  saleRecordedEmail,
  commissionWithdrawableEmail,
  commissionCancelledEmail,
  affiliateInviteEmail,
  organizerNewAffiliateEmail,
  organizerFirstSaleEmail,
} from './emails';
