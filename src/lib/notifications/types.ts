// Asikko Pulse — channel-agnostic notification types.
// Product-agnostic: no ticket/event-specific shapes leak in here.

export type NotificationChannel = 'email' | 'in_app' | 'push' | 'sms' | 'whatsapp';

export type NotificationType =
  | 'organizer_update'
  | 'new_event'
  | 'recommendation_digest'
  | 'saved_event_alert'
  // Asikko Amplify (affiliate / referral) notices:
  | 'affiliate_sale'
  | 'affiliate_commission_withdrawable'
  | 'affiliate_commission_cancelled'
  | 'affiliate_campaign_joined'
  | 'affiliate_invite'
  | 'organizer_new_affiliate'
  // PWA Phase 3 — attendee-facing notices:
  | 'ticket_purchase'
  | 'ticket_transfer_initiated'
  | 'ticket_transfer_received'
  | 'ticket_transfer_accepted'
  | 'event_reminder'
  | 'flexpay_reminder'
  | 'flexpay_completed'
  | 'pulse_update'
  | 'pulse_new_event'
  | 'refund_update'
  // PWA Phase 3 — admin-facing notices:
  | 'withdrawal_request'
  | 'refund_request'
  | 'fraud_alert'
  | 'failed_payment'
  // Admin-initiated broadcast / announcement:
  | 'admin_broadcast';

/**
 * Category + criticality metadata for a notification type. The `category` is the
 * key the user toggles on/off inside notification_preferences.categories; a
 * missing key means opted-in (opt-out model, matching the email prefs). Critical
 * notices may bypass quiet hours when the user enabled critical_bypass.
 */
export interface NotificationTypeMeta {
  /** Toggle key inside notification_preferences.categories. */
  category: string;
  /** Critical notices (money, security, entry) may bypass quiet hours. */
  critical: boolean;
}

export const NOTIFICATION_TYPE_META: Record<NotificationType, NotificationTypeMeta> = {
  organizer_update: { category: 'organizer_updates', critical: false },
  new_event: { category: 'new_event_alerts', critical: false },
  recommendation_digest: { category: 'recommendations', critical: false },
  saved_event_alert: { category: 'saved_event_alerts', critical: false },
  affiliate_sale: { category: 'affiliate_updates', critical: false },
  affiliate_commission_withdrawable: { category: 'affiliate_updates', critical: false },
  affiliate_commission_cancelled: { category: 'affiliate_updates', critical: false },
  affiliate_campaign_joined: { category: 'affiliate_updates', critical: false },
  affiliate_invite: { category: 'affiliate_updates', critical: false },
  organizer_new_affiliate: { category: 'vendor_promotions', critical: false },
  // Attendee
  ticket_purchase: { category: 'ticket_purchase', critical: true },
  ticket_transfer_initiated: { category: 'ticket_transfers', critical: true },
  ticket_transfer_received: { category: 'ticket_transfers', critical: true },
  ticket_transfer_accepted: { category: 'ticket_transfers', critical: true },
  event_reminder: { category: 'event_reminders', critical: true },
  flexpay_reminder: { category: 'flexpay_updates', critical: true },
  flexpay_completed: { category: 'flexpay_updates', critical: true },
  pulse_update: { category: 'organizer_updates', critical: false },
  pulse_new_event: { category: 'new_event_alerts', critical: false },
  refund_update: { category: 'refund_updates', critical: true },
  // Admin
  withdrawal_request: { category: 'admin_alerts', critical: true },
  refund_request: { category: 'admin_alerts', critical: true },
  fraud_alert: { category: 'admin_alerts', critical: true },
  failed_payment: { category: 'admin_alerts', critical: true },
  // Admin broadcast: non-critical announcement → respects quiet hours.
  admin_broadcast: { category: 'announcements', critical: false },
};

export interface NotificationPayload {
  /** Email subject line (falls back to `title` when omitted). */
  subject?: string;
  /** Short headline — used for the in-app inbox title and as an email subject fallback. */
  title: string;
  /** Plain body text — used for the in-app inbox body and a default email body. */
  body: string;
  /** Pre-built HTML email body. When omitted the dispatcher wraps `body` in the brand shell. */
  html?: string;
  /** Deep link for the in-app inbox / email CTA. */
  link?: string;
  /** Arbitrary structured metadata persisted to notification_history.payload. */
  data?: Record<string, unknown>;
}

export interface DispatchInput {
  userId: string;
  type: NotificationType;
  /** Channels to attempt. Defaults to ['email', 'in_app']. */
  channels?: NotificationChannel[];
  payload: NotificationPayload;
  /**
   * Optional explicit email-preference key override (into profiles.email_notifications).
   * When omitted, a key is derived from `type` (see dispatch.ts).
   */
  prefKey?: string;
}
