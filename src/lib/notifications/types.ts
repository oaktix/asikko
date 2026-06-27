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
  | 'organizer_new_affiliate';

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
