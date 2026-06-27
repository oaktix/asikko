import { adminSupabase } from '@/lib/supabase/admin';

// Asikko Pulse — personalised event discovery scoring.
//
// Server-side lib. computeDiscoveryForUser uses the service-role client (it runs
// in cron and reads across users); the section helpers accept a caller-supplied
// Supabase client (server or admin) so they can run under the page's session.
//
// DEFENSIVE BY DESIGN: every exported function is wrapped in try/catch and
// returns [] on any error. These power homepage sections that must NEVER crash
// the page.

// A permissive Supabase client type — these helpers issue plain reads and work
// with either the server (RLS) client or the service-role client.
type AnySupabaseClient = {
  from: (table: string) => any;
};

export interface ScoredEvent {
  event: any;
  score: number;
  reasons: string[];
}

// ---------------------------------------------------------------------------
// Scoring weights (tuneable). Named consts so phases/tests can reference them.
// ---------------------------------------------------------------------------
const WEIGHT_FOLLOWS_ORGANIZER = 50; // user follows this event's organizer (big)
const WEIGHT_CATEGORY_AFFINITY = 20; // matches a category the user has bought into
const WEIGHT_SAVED_SIMILAR = 15;     // same category as something the user saved
const WEIGHT_POPULARITY = 10;        // scaled by ticket sales (capped)
const WEIGHT_RECENCY = 8;            // newer/sooner events get a nudge

const POPULARITY_CAP = 50;           // tickets sold beyond this don't add more
const DEFAULT_LIMIT = 24;

// Columns selected for event cards across Pulse sections.
const EVENT_CARD_COLUMNS =
  'id, title, slug, category, start_date, end_date, featured_image, status, organizer_id, pricing_type';

/**
 * Compute and rank candidate events for a user. Fetches published, non-deleted,
 * future events and scores each by: follows-organizer, category affinity (from
 * the user's past tickets), saved-similar, recency, and popularity. Returns
 * sorted desc. Never throws — returns [] on error.
 */
export async function computeDiscoveryForUser(
  userId: string,
  opts?: { limit?: number },
): Promise<ScoredEvent[]> {
  try {
    const limit = opts?.limit ?? DEFAULT_LIMIT;
    const admin = adminSupabase();
    const nowIso = new Date().toISOString();

    // Candidate events: published, not soft-deleted, in the future.
    const { data: candidates } = await admin
      .from('events')
      .select(EVENT_CARD_COLUMNS)
      .eq('status', 'published')
      .is('deleted_at', null)
      .gte('start_date', nowIso)
      .order('start_date', { ascending: true })
      .limit(200);

    const events: any[] = candidates ?? [];
    if (events.length === 0) return [];

    // --- Signal: organizers the user follows ---
    const followedOrganizers = new Set<string>();
    try {
      const { data: follows } = await admin
        .from('follows')
        .select('organizer_id')
        .eq('follower_id', userId);
      for (const f of follows ?? []) followedOrganizers.add(f.organizer_id);
    } catch {
      /* non-fatal */
    }

    // --- Signal: category affinity from past tickets ---
    const categoryAffinity = new Map<string, number>(); // category -> count
    try {
      const { data: tickets } = await admin
        .from('tickets')
        .select('event:events(category)')
        .eq('buyer_id', userId)
        .limit(200);
      for (const t of tickets ?? []) {
        const cat = (t as any)?.event?.category;
        if (cat) categoryAffinity.set(cat, (categoryAffinity.get(cat) ?? 0) + 1);
      }
    } catch {
      /* non-fatal */
    }

    // --- Signal: categories of saved events (saved-similar) ---
    const savedCategories = new Set<string>();
    try {
      const { data: saved } = await admin
        .from('saved_events')
        .select('event:events(category)')
        .eq('user_id', userId)
        .limit(200);
      for (const s of saved ?? []) {
        const cat = (s as any)?.event?.category;
        if (cat) savedCategories.add(cat);
      }
    } catch {
      /* non-fatal */
    }

    // --- Signal: popularity (ticket counts per candidate event) ---
    const popularity = new Map<string, number>();
    try {
      const eventIds = events.map((e) => e.id);
      const { data: soldRows } = await admin
        .from('tickets')
        .select('event_id')
        .in('event_id', eventIds)
        .limit(5000);
      for (const r of soldRows ?? []) {
        const id = (r as any).event_id;
        popularity.set(id, (popularity.get(id) ?? 0) + 1);
      }
    } catch {
      /* non-fatal */
    }

    const now = Date.now();
    const scored: ScoredEvent[] = events.map((event) => {
      let score = 0;
      const reasons: string[] = [];

      if (event.organizer_id && followedOrganizers.has(event.organizer_id)) {
        score += WEIGHT_FOLLOWS_ORGANIZER;
        reasons.push('You follow this organizer');
      }

      if (event.category && categoryAffinity.has(event.category)) {
        score += WEIGHT_CATEGORY_AFFINITY;
        reasons.push(`You like ${event.category} events`);
      }

      if (event.category && savedCategories.has(event.category)) {
        score += WEIGHT_SAVED_SIMILAR;
        reasons.push('Similar to events you saved');
      }

      const sold = popularity.get(event.id) ?? 0;
      if (sold > 0) {
        score += (Math.min(sold, POPULARITY_CAP) / POPULARITY_CAP) * WEIGHT_POPULARITY;
        if (sold >= 10) reasons.push('Selling fast');
      }

      // Recency / soonness: events starting sooner get a small linear boost
      // within a ~30-day window.
      const startMs = event.start_date ? new Date(event.start_date).getTime() : 0;
      if (startMs > now) {
        const daysOut = (startMs - now) / (1000 * 60 * 60 * 24);
        const soonness = Math.max(0, 1 - daysOut / 30);
        score += soonness * WEIGHT_RECENCY;
      }

      return { event, score, reasons };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  } catch (err) {
    console.error('⚠ computeDiscoveryForUser failed:', err);
    return [];
  }
}

/**
 * Future published events from organizers the user follows. Accepts a caller
 * Supabase client. Never throws — returns [] on error.
 */
export async function getFollowedOrganizerEvents(
  userId: string,
  supabase: AnySupabaseClient,
  limit = 12,
): Promise<any[]> {
  try {
    const { data: follows } = await supabase
      .from('follows')
      .select('organizer_id')
      .eq('follower_id', userId);

    const organizerIds = (follows ?? []).map((f: any) => f.organizer_id);
    if (organizerIds.length === 0) return [];

    const { data: events } = await supabase
      .from('events')
      .select(EVENT_CARD_COLUMNS)
      .in('organizer_id', organizerIds)
      .eq('status', 'published')
      .is('deleted_at', null)
      .gte('start_date', new Date().toISOString())
      .order('start_date', { ascending: true })
      .limit(limit);

    return events ?? [];
  } catch (err) {
    console.error('⚠ getFollowedOrganizerEvents failed:', err);
    return [];
  }
}

/**
 * Recently viewed events for a user, deduped (latest first), excluding events
 * that have already started/ended. Accepts a caller Supabase client. Never
 * throws — returns [] on error.
 */
export async function getRecentlyViewed(
  userId: string,
  supabase: AnySupabaseClient,
  limit = 12,
): Promise<any[]> {
  try {
    const { data: views } = await supabase
      .from('event_views')
      .select(`event_id, viewed_at, event:events(${EVENT_CARD_COLUMNS}, deleted_at)`)
      .eq('user_id', userId)
      .order('viewed_at', { ascending: false })
      .limit(100);

    const now = Date.now();
    const seen = new Set<string>();
    const out: any[] = [];

    for (const v of (views ?? []) as any[]) {
      const event = v.event;
      if (!event) continue;
      if (seen.has(event.id)) continue;
      if (event.deleted_at) continue;
      if (event.status !== 'published') continue;
      const startMs = event.start_date ? new Date(event.start_date).getTime() : 0;
      if (startMs && startMs < now) continue; // exclude past events
      seen.add(event.id);
      out.push(event);
      if (out.length >= limit) break;
    }

    return out;
  } catch (err) {
    console.error('⚠ getRecentlyViewed failed:', err);
    return [];
  }
}
