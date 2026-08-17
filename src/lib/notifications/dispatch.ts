import { adminSupabase } from '@/lib/supabase/admin';
import { sendViaEmail } from './channels/email';
import { sendViaInApp } from './channels/inApp';
import { sendViaPush, isQuietHours, type QuietHoursPrefs } from './channels/push';
import {
  NOTIFICATION_TYPE_META,
  type DispatchInput,
  type NotificationChannel,
  type NotificationPayload,
  type NotificationType,
} from './types';

/**
 * Channel-agnostic notification dispatcher for Asikko Pulse.
 *
 * Fire-and-forget infrastructure: every path is defensively wrapped and NEVER
 * throws — callers (cron, route handlers, server actions) must not be broken by
 * a delivery hiccup. Product-agnostic: no ticket/event-specific logic lives here.
 *
 * Uses the service-role client (adminSupabase) to resolve recipient prefs,
 * resolve the email address (profiles has no reliable email column), and to log
 * notification_history rows (writes are service-role only by RLS).
 */

const DEFAULT_CHANNELS: NotificationChannel[] = ['email', 'in_app', 'push'];

/** Shape of a notification_preferences row (push categories + quiet hours). */
interface NotificationPrefs extends QuietHoursPrefs {
  categories?: Record<string, unknown> | null;
  critical_bypass?: boolean | null;
  channels?: Record<string, unknown> | null;
}

/**
 * Maps a NotificationType to the email-preference key inside
 * profiles.email_notifications. Missing keys are treated as `true` (opt-out).
 */
const TYPE_TO_PREF_KEY: Record<NotificationType, string> = {
  organizer_update: 'organizer_updates',
  new_event: 'new_event_alerts',
  recommendation_digest: 'recommendations',
  saved_event_alert: 'saved_event_alerts',
  // Asikko Amplify — affiliate-facing notices share one opt-out key
  // (`affiliate_updates`); organizer-facing affiliate notices reuse the
  // existing `vendor_promotions` key. Missing key === opted-in (opt-out model).
  affiliate_sale: 'affiliate_updates',
  affiliate_commission_withdrawable: 'affiliate_updates',
  affiliate_commission_cancelled: 'affiliate_updates',
  affiliate_campaign_joined: 'affiliate_updates',
  affiliate_invite: 'affiliate_updates',
  organizer_new_affiliate: 'vendor_promotions',
  // PWA Phase 3 — email opt-out keys (missing key === opted-in).
  ticket_purchase: 'ticket_purchase_confirmations',
  ticket_transfer_initiated: 'ticket_transfers',
  ticket_transfer_received: 'ticket_transfers',
  ticket_transfer_accepted: 'ticket_transfers',
  event_reminder: 'event_reminders',
  flexpay_reminder: 'flexpay_updates',
  flexpay_completed: 'flexpay_updates',
  pulse_update: 'organizer_updates',
  pulse_new_event: 'new_event_alerts',
  refund_update: 'refund_updates',
  withdrawal_request: 'admin_alerts',
  refund_request: 'admin_alerts',
  fraud_alert: 'admin_alerts',
  failed_payment: 'admin_alerts',
  admin_broadcast: 'announcements',
};

/** Resolve the email pref key for a dispatch (explicit override wins). */
function resolvePrefKey(input: DispatchInput): string {
  return input.prefKey ?? TYPE_TO_PREF_KEY[input.type] ?? input.type;
}

/** Insert a notification_history audit row. Swallows all errors. */
async function logHistory(opts: {
  userId: string;
  channel: NotificationChannel;
  type: NotificationType;
  payload: NotificationPayload;
  status: 'sent' | 'failed' | 'skipped';
  error?: string;
}): Promise<void> {
  try {
    await adminSupabase()
      .from('notification_history')
      .insert({
        user_id: opts.userId,
        channel: opts.channel,
        type: opts.type,
        subject: opts.payload.subject ?? opts.payload.title ?? null,
        payload: opts.payload.data ?? {},
        status: opts.status,
        error: opts.error ?? null,
      });
  } catch (err) {
    console.error('⚠ notification_history insert threw:', err);
  }
}

/**
 * Dispatch a single notification across its channels, respecting email prefs.
 * Never throws.
 */
export async function dispatchNotification(input: DispatchInput): Promise<void> {
  try {
    const admin = adminSupabase();
    const channels = input.channels ?? DEFAULT_CHANNELS;

    // 1. Resolve recipient prefs (profiles has no reliable email column).
    let emailPrefs: Record<string, unknown> = {};
    try {
      const { data: profile } = await admin
        .from('profiles')
        .select('id, full_name, email_notifications')
        .eq('id', input.userId)
        .maybeSingle();
      if (profile?.email_notifications && typeof profile.email_notifications === 'object') {
        emailPrefs = profile.email_notifications as Record<string, unknown>;
      }
    } catch (err) {
      console.error('⚠ dispatch: failed to read profile prefs:', err);
    }

    // 2. Resolve the recipient email via the auth admin API.
    let userEmail = '';
    try {
      const { data: authUser } = await admin.auth.admin.getUserById(input.userId);
      userEmail = authUser?.user?.email ?? '';
    } catch (err) {
      console.error('⚠ dispatch: failed to resolve user email:', err);
    }

    // 2b. Resolve push/quiet-hours prefs from notification_preferences (best-effort).
    let pushPrefs: NotificationPrefs = {};
    try {
      const { data: pref } = await admin
        .from('notification_preferences')
        .select('categories, quiet_hours, critical_bypass, channels')
        .eq('user_id', input.userId)
        .maybeSingle();
      if (pref && typeof pref === 'object') pushPrefs = pref as NotificationPrefs;
    } catch (err) {
      console.error('⚠ dispatch: failed to read push prefs:', err);
    }

    // 3. Email opt-out check (missing key === opted-in).
    const prefKey = resolvePrefKey(input);
    const emailAllowed = emailPrefs[prefKey] !== false;

    // 3b. Push gating. Type metadata drives the category toggle + criticality.
    const typeMeta = NOTIFICATION_TYPE_META[input.type];
    const pushChannelOn = (pushPrefs.channels?.push ?? true) !== false;
    const categoryKey = typeMeta?.category ?? input.type;
    // Opt-out model: a missing category key means opted-in.
    const categoryOn = (pushPrefs.categories?.[categoryKey] ?? true) !== false;
    const isCritical = typeMeta?.critical ?? false;
    const criticalBypass = pushPrefs.critical_bypass === true;
    const inQuietHours = isQuietHours(pushPrefs);
    // Suppress non-critical push during quiet hours. Critical push only passes
    // when the user explicitly enabled critical_bypass.
    const quietSuppressed = inQuietHours && !(isCritical && criticalBypass);
    const pushAllowed = pushChannelOn && categoryOn && !quietSuppressed;

    // 4. Walk each active channel.
    for (const channel of channels) {
      try {
        if (channel === 'email') {
          if (!emailAllowed) {
            // User opted out of this email type — still allow other channels.
            await logHistory({
              userId: input.userId,
              channel,
              type: input.type,
              payload: input.payload,
              status: 'skipped',
              error: `opted out via pref "${prefKey}"`,
            });
            continue;
          }
          if (!userEmail) {
            await logHistory({
              userId: input.userId,
              channel,
              type: input.type,
              payload: input.payload,
              status: 'skipped',
              error: 'no email address resolved',
            });
            continue;
          }
          const ok = await sendViaEmail(userEmail, input.payload);
          await logHistory({
            userId: input.userId,
            channel,
            type: input.type,
            payload: input.payload,
            status: ok ? 'sent' : 'failed',
          });
        } else if (channel === 'in_app') {
          const ok = await sendViaInApp(input.userId, input.payload, input.type);
          await logHistory({
            userId: input.userId,
            channel,
            type: input.type,
            payload: input.payload,
            status: ok ? 'sent' : 'failed',
          });
        } else if (channel === 'push') {
          if (!pushAllowed) {
            const reason = !pushChannelOn
              ? 'push channel disabled'
              : !categoryOn
                ? `category "${categoryKey}" disabled`
                : 'suppressed by quiet hours';
            await logHistory({
              userId: input.userId,
              channel,
              type: input.type,
              payload: input.payload,
              status: 'skipped',
              error: reason,
            });
            continue;
          }
          const result = await sendViaPush(input.userId, input.payload);
          await logHistory({
            userId: input.userId,
            channel,
            type: input.type,
            payload: input.payload,
            status: result,
          });
        } else {
          // sms | whatsapp — adapters not yet implemented.
          await logHistory({
            userId: input.userId,
            channel,
            type: input.type,
            payload: input.payload,
            status: 'skipped',
            error: `channel "${channel}" not implemented`,
          });
        }
      } catch (err) {
        console.error(`⚠ dispatch: channel "${channel}" threw:`, err);
        await logHistory({
          userId: input.userId,
          channel,
          type: input.type,
          payload: input.payload,
          status: 'failed',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  } catch (err) {
    // Absolute backstop — dispatch must never throw.
    console.error('⚠ dispatchNotification fatal:', err);
  }
}

/** Dispatch many notifications sequentially. Never throws. */
export async function dispatchBulk(inputs: DispatchInput[]): Promise<void> {
  for (const input of inputs) {
    await dispatchNotification(input);
  }
}
