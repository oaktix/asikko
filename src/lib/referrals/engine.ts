/**
 * Asikko Amplify — reusable referral / affiliate engine.
 *
 * This module is deliberately PRODUCT-AGNOSTIC: it only knows about campaigns,
 * affiliates, conversions and money. Anything ticket-specific lives in the
 * adapter / callers, keyed off `campaign.subject_type === 'event_ticket'`. The
 * same engine can later back vendor bookings, venues, products, etc.
 *
 * Commission is computed on TICKET VALUE ONLY (never platform fees); callers
 * thread the ticket value in — the engine does pure math.
 *
 * All DB writes here use the service-role client (RLS-bypassing): the engine
 * runs from trusted server contexts only (webhook, cron, server actions). Every
 * exported async function NEVER throws — they run in money / webhook paths and
 * must not break the caller. They return result objects or swallow + log.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminSupabase } from '@/lib/supabase/admin';
import type {
  CommissionType,
  RecordConversionInput,
  AffiliateStats,
} from './types';

type Client = SupabaseClient;

const CAMPAIGNS = 'referral_campaigns';
const AFFILIATES = 'campaign_affiliates';
const CONVERSIONS = 'referral_conversions';
const CLICKS = 'referral_clicks';

/** Round to 2 decimal places (money). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function db(): Client {
  return adminSupabase() as unknown as Client;
}

// ---------------------------------------------------------------------------
// Pure math + code generation
// ---------------------------------------------------------------------------

/**
 * Compute the commission for a conversion.
 *   percentage => ticketValue * value / 100
 *   fixed      => value * quantity
 * Never negative.
 */
export function computeCommission(
  type: CommissionType,
  value: number,
  ticketValue: number,
  quantity: number,
): number {
  const v = Number.isFinite(value) ? value : 0;
  const tv = Number.isFinite(ticketValue) ? ticketValue : 0;
  const qty = Number.isFinite(quantity) ? quantity : 0;
  let raw: number;
  if (type === 'percentage') {
    raw = (tv * v) / 100;
  } else {
    raw = v * qty;
  }
  return round2(Math.max(0, raw));
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous chars

function randomChars(len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

/**
 * Generate a (ref_code, promo_code) pair from a seed (e.g. the affiliate's
 * name). The base is an uppercase-alphanumeric slug of the seed plus a short
 * random suffix; promo_code = ref_code + a 2-digit suffix.
 *
 * NOT guaranteed unique — the join route handles collisions (unique constraints
 * on ref_code / promo_code) by retrying. This runs at join time in normal app
 * code (not a deterministic workflow), so Math.random is fine here.
 */
export function generateCodes(seed: string): { refCode: string; promoCode: string } {
  const base = String(seed ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  const stem = (base || 'AMP') + randomChars(4);
  const refCode = stem;
  const promoCode = stem + String(Math.floor(Math.random() * 90) + 10); // 2 digits
  return { refCode, promoCode };
}

// ---------------------------------------------------------------------------
// Conversion recording (webhook path) — fraud checks live here (A3)
// ---------------------------------------------------------------------------

/**
 * Resolve the affiliate's email (best-effort, via the auth admin API). Returns
 * '' when unavailable — fraud email-match checks then skip gracefully.
 */
async function resolveEmail(profileId: string | null): Promise<string> {
  if (!profileId) return '';
  try {
    const { data } = await adminSupabase().auth.admin.getUserById(profileId);
    return (data?.user?.email ?? '').toLowerCase();
  } catch (err) {
    console.error('⚠ amplify: resolveEmail failed:', err);
    return '';
  }
}

/**
 * Record a conversion attributed to the affiliate identified by `input.code`
 * (ref_code OR promo_code, active only). Computes commission from the campaign,
 * runs basic fraud checks (A3), and inserts a referral_conversions row
 * (status 'pending' or 'flagged'). Idempotent on transaction_id (a redelivered
 * webhook is a no-op). NEVER throws.
 */
export async function recordConversion(
  input: RecordConversionInput,
): Promise<{ recorded: boolean; conversionId?: string; reason?: string }> {
  try {
    const client = db();

    // 1. Resolve the affiliate membership by code (active only) + its campaign.
    const { data: affiliate, error: affErr } = await client
      .from(AFFILIATES)
      .select('id, campaign_id, affiliate_id, status')
      .or(`ref_code.eq.${input.code},promo_code.eq.${input.code}`)
      .eq('status', 'active')
      .maybeSingle();

    if (affErr) {
      console.error('⚠ amplify: recordConversion affiliate lookup failed:', affErr);
      return { recorded: false, reason: 'lookup_error' };
    }
    if (!affiliate) {
      return { recorded: false, reason: 'no_affiliate' };
    }

    // Campaign must be active (or at least exist) to attribute + price.
    const { data: campaign, error: campErr } = await client
      .from(CAMPAIGNS)
      .select('id, commission_type, commission_value, subject_id, status')
      .eq('id', affiliate.campaign_id)
      .maybeSingle();

    if (campErr || !campaign) {
      console.error('⚠ amplify: recordConversion campaign lookup failed:', campErr);
      return { recorded: false, reason: 'no_campaign' };
    }

    // 2. Commission from the campaign config (ticket value only).
    const commission = computeCommission(
      campaign.commission_type as CommissionType,
      Number(campaign.commission_value),
      Number(input.ticketValue),
      Number(input.quantity),
    );

    // 3. Basic fraud checks (A3). Advanced heuristics are deferred (see TODO).
    let status: 'pending' | 'flagged' = 'pending';
    let flagReason: string | null = null;

    // Self-purchase: the buyer is the affiliate themselves.
    if (input.buyerId && input.buyerId === affiliate.affiliate_id) {
      status = 'flagged';
      flagReason = 'self_purchase';
    } else if (input.buyerId) {
      // Buyer email == affiliate email (best-effort; skip if unavailable).
      const [buyerEmail, affEmail] = await Promise.all([
        resolveEmail(input.buyerId),
        resolveEmail(affiliate.affiliate_id),
      ]);
      if (buyerEmail && affEmail && buyerEmail === affEmail) {
        status = 'flagged';
        flagReason = 'buyer_email_matches_affiliate';
      }
    }
    // TODO(amplify): advanced fraud heuristics are DEFERRED — same device /
    // payment method, click spikes, conversion-rate anomalies, velocity. The
    // flag_reason column already supports them; wire detectors in later.

    // 4. Insert (idempotent on transaction_id via partial unique index).
    const { data: inserted, error: insErr } = await client
      .from(CONVERSIONS)
      .insert({
        campaign_id: campaign.id,
        campaign_affiliate_id: affiliate.id,
        affiliate_id: affiliate.affiliate_id,
        transaction_id: input.transactionId,
        buyer_id: input.buyerId,
        ticket_value: round2(Number(input.ticketValue) || 0),
        quantity: Math.max(1, Math.trunc(Number(input.quantity) || 1)),
        commission,
        status,
        flag_reason: flagReason,
        event_end: input.eventEnd ?? null,
      })
      .select('id')
      .single();

    if (insErr) {
      // 23505 = unique_violation => transaction already recorded (idempotent).
      if ((insErr as { code?: string }).code === '23505') {
        return { recorded: false, reason: 'already_recorded' };
      }
      console.error('⚠ amplify: recordConversion insert failed:', insErr);
      return { recorded: false, reason: 'insert_error' };
    }

    return { recorded: true, conversionId: inserted?.id };
  } catch (err) {
    console.error('⚠ amplify: recordConversion threw:', err);
    return { recorded: false, reason: 'exception' };
  }
}

/**
 * Cancel the conversion attributed to a transaction (refund / fraud rejection).
 * Only affects non-terminal rows (pending / approved / flagged). NEVER throws.
 */
export async function cancelConversionByTransaction(transactionId: string): Promise<void> {
  try {
    if (!transactionId) return;
    const { error } = await db()
      .from(CONVERSIONS)
      .update({ status: 'cancelled' })
      .eq('transaction_id', transactionId)
      .in('status', ['pending', 'approved', 'flagged']);
    if (error) {
      console.error('⚠ amplify: cancelConversionByTransaction failed:', error);
    }
  } catch (err) {
    console.error('⚠ amplify: cancelConversionByTransaction threw:', err);
  }
}

/**
 * Settle ended-campaign conversions: pending -> approved (withdrawable) when the
 * event has ended (event_end < now). Phase B cron calls this. NEVER throws.
 */
export async function settleEndedCampaignConversions(
  now: string,
): Promise<{ approved: number }> {
  try {
    const { data, error } = await db()
      .from(CONVERSIONS)
      .update({ status: 'approved', approved_at: now })
      .eq('status', 'pending')
      .not('event_end', 'is', null)
      .lt('event_end', now)
      .select('id');
    if (error) {
      console.error('⚠ amplify: settleEndedCampaignConversions failed:', error);
      return { approved: 0 };
    }
    return { approved: data?.length ?? 0 };
  } catch (err) {
    console.error('⚠ amplify: settleEndedCampaignConversions threw:', err);
    return { approved: 0 };
  }
}

// ---------------------------------------------------------------------------
// Read aggregates (dashboard)
// ---------------------------------------------------------------------------

const ZERO_STATS: AffiliateStats = {
  totalEarnings: 0,
  pendingEarnings: 0,
  withdrawable: 0,
  clicks: 0,
  ticketsSold: 0,
  conversionRate: 0,
  campaignsJoined: 0,
};

/**
 * Aggregate dashboard stats for an affiliate. Defensive: returns zeros on error.
 * `supabase` may be any client (server / service role) — reads are owner-scoped
 * by RLS when a user-session client is passed.
 */
export async function getAffiliateStats(
  affiliateId: string,
  supabase: Client,
): Promise<AffiliateStats> {
  try {
    if (!affiliateId) return { ...ZERO_STATS };

    // Conversions (commission + status + click denominator).
    const { data: conversions, error: convErr } = await supabase
      .from(CONVERSIONS)
      .select('commission, status')
      .eq('affiliate_id', affiliateId);
    if (convErr) {
      console.error('⚠ amplify: getAffiliateStats conversions failed:', convErr);
    }

    let totalEarnings = 0;
    let pendingEarnings = 0;
    let withdrawable = 0;
    let ticketsSold = 0;
    for (const c of conversions ?? []) {
      const amount = Number(c.commission) || 0;
      const status = c.status as string;
      if (status === 'cancelled') continue;
      ticketsSold += 1;
      if (status === 'approved') {
        totalEarnings += amount;
        withdrawable += amount;
      } else if (status === 'pending') {
        totalEarnings += amount;
        pendingEarnings += amount;
      }
      // 'flagged' counts as a (non-cancelled) sale but earns nothing until resolved.
    }

    // Active memberships joined by this affiliate.
    const { data: memberships } = await supabase
      .from(AFFILIATES)
      .select('id')
      .eq('affiliate_id', affiliateId)
      .eq('status', 'active');
    const membershipIds = (memberships ?? []).map((m) => m.id as string);
    const campaignsJoined = membershipIds.length;

    // Clicks across this affiliate's memberships.
    let clicks = 0;
    if (membershipIds.length > 0) {
      const { count } = await supabase
        .from(CLICKS)
        .select('id', { count: 'exact', head: true })
        .in('campaign_affiliate_id', membershipIds);
      clicks = count ?? 0;
    }

    const conversionRate = clicks > 0 ? round2((ticketsSold / clicks) * 100) : 0;

    return {
      totalEarnings: round2(totalEarnings),
      pendingEarnings: round2(pendingEarnings),
      withdrawable: round2(withdrawable),
      clicks,
      ticketsSold,
      conversionRate,
      campaignsJoined,
    };
  } catch (err) {
    console.error('⚠ amplify: getAffiliateStats threw:', err);
    return { ...ZERO_STATS };
  }
}
