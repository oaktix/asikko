import { adminSupabase } from '@/lib/supabase/admin';
import type { NotificationPayload } from '../types';

/**
 * Web Push channel adapter.
 *
 * Loads the user's push_subscriptions and fans the payload out to each endpoint
 * via the `web-push` library, configured with VAPID env. Dead endpoints
 * (404/410) are pruned. Degrades gracefully — like the email channel without
 * RESEND_API_KEY — returning `'skipped'` when VAPID env or the `web-push`
 * dependency is absent. NEVER throws.
 *
 * Required env (all optional at build time; absent => no-op):
 *   VAPID_PUBLIC_KEY   — base64url application server public key
 *   VAPID_PRIVATE_KEY  — base64url application server private key
 *   VAPID_SUBJECT      — "mailto:hello@asikko.com" or an https origin
 */

export type PushResult = 'sent' | 'skipped' | 'failed';

interface StoredSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Lazily resolve the configured `web-push` client. Returns null (never throws)
 * when env is missing or the optional dependency is not installed, so a missing
 * dep/key can never break the build or a money path.
 */
async function getWebPush(): Promise<typeof import('web-push') | null> {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:hello@asikko.com';
  if (!publicKey || !privateKey) return null;
  try {
    // Lazy import so a missing optional dependency never breaks the build.
    const mod = await import('web-push');
    const webpush = (mod as { default?: typeof import('web-push') }).default ?? mod;
    webpush.setVapidDetails(subject, publicKey, privateKey);
    return webpush;
  } catch (err) {
    console.error('⚠ push: web-push unavailable (dependency missing?):', err);
    return null;
  }
}

/**
 * Send a push notification to every subscription the user has registered.
 *
 * @returns 'sent' when at least one endpoint accepted, 'skipped' when push is
 *   not configured / the user has no subscriptions, 'failed' otherwise.
 */
export async function sendViaPush(
  userId: string,
  payload: NotificationPayload,
): Promise<PushResult> {
  if (!userId) return 'skipped';

  const webpush = await getWebPush();
  if (!webpush) return 'skipped';

  let subs: StoredSubscription[] = [];
  try {
    const { data } = await adminSupabase()
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', userId);
    subs = (data as StoredSubscription[] | null) ?? [];
  } catch (err) {
    console.error('⚠ push: failed to load subscriptions:', err);
    return 'failed';
  }

  if (subs.length === 0) return 'skipped';

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    data: {
      link: payload.link ?? null,
      ...(payload.data ?? {}),
    },
  });

  let anySent = false;
  const deadIds: string[] = [];

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        body,
      );
      anySent = true;
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        // Endpoint is gone — prune it.
        deadIds.push(sub.id);
      } else {
        console.error('⚠ push: send failed for endpoint:', statusCode ?? err);
      }
    }
  }

  // Prune dead endpoints (best-effort).
  if (deadIds.length > 0) {
    try {
      await adminSupabase().from('push_subscriptions').delete().in('id', deadIds);
    } catch (err) {
      console.error('⚠ push: failed to prune dead endpoints:', err);
    }
  }

  if (anySent) return 'sent';
  // All endpoints were dead/failed.
  return deadIds.length === subs.length ? 'skipped' : 'failed';
}

// -----------------------------------------------------------------------------
// Quiet-hours helper
// -----------------------------------------------------------------------------

export interface QuietHoursPrefs {
  quiet_hours?: { start?: string | null; end?: string | null; tz?: string | null } | null;
}

/** Parse an "HH:MM" string into minutes-since-midnight, or null when invalid. */
function parseHHMM(value: string | null | undefined): number | null {
  if (!value || typeof value !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * True when `now` falls inside the user's quiet-hours window. The window may
 * wrap past midnight (e.g. 22:00 → 07:00). The comparison is done in the user's
 * configured timezone (`quiet_hours.tz`), falling back to a server default
 * (Africa/Lagos for Asikko's NGN audience) when absent. Never throws.
 */
export function isQuietHours(prefs: QuietHoursPrefs | null | undefined, now: Date = new Date()): boolean {
  const qh = prefs?.quiet_hours;
  if (!qh) return false;
  const start = parseHHMM(qh.start);
  const end = parseHHMM(qh.end);
  if (start === null || end === null) return false;
  if (start === end) return false; // zero-width window => never quiet.

  const tz = qh.tz || 'Africa/Lagos';
  let minutesNow: number;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: tz,
    }).formatToParts(now);
    const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    minutesNow = hh * 60 + mm;
  } catch {
    // Invalid tz — fall back to UTC rather than suppressing erroneously.
    minutesNow = now.getUTCHours() * 60 + now.getUTCMinutes();
  }

  if (start < end) {
    // Same-day window, e.g. 01:00 → 06:00.
    return minutesNow >= start && minutesNow < end;
  }
  // Wraps midnight, e.g. 22:00 → 07:00.
  return minutesNow >= start || minutesNow < end;
}
