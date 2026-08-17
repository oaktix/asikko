/**
 * Asikko Amplify — marketplace view helpers (server-side).
 *
 * Builds the public, privacy-safe "campaign card" view model used by the public
 * marketplace (/amplify) and the Smart Match recommendation rails. Only exposes
 * aggregate, non-sensitive data (commission, event meta, affiliate count,
 * tickets remaining) — never buyer info.
 *
 * DEFENSIVE BY DESIGN: every exported function is wrapped in try/catch and
 * returns [] / null on error so it can never crash a page.
 */
import { adminSupabase } from '@/lib/supabase/admin';
import type { CommissionType } from './types';

/** A privacy-safe campaign card for the public marketplace. */
export interface CampaignCardData {
  campaignId: string;
  eventId: string;
  eventTitle: string;
  eventSlug: string | null;
  featuredImage: string | null;
  category: string | null;
  startDate: string | null;
  organizerName: string;
  organizerId: string;
  commissionType: CommissionType;
  commissionValue: number;
  /** Human label e.g. "10%" or "₦1,000/ticket". */
  commissionLabel: string;
  /** Lowest paid ticket price (₦) — drives "earning potential" sort. 0 when free/unknown. */
  ticketPrice: number;
  location: string;
  city: string | null;
  /** Tickets remaining; null = unlimited / unknown ("—"). */
  ticketsRemaining: number | null;
  affiliateCount: number;
  /** Estimated earning potential = commission per ticket × lowest price (for sorting). */
  earningPotential: number;
}

const EVENT_COLUMNS =
  'id, title, slug, featured_image, category, start_date, status, deleted_at, venue_details, max_attendees, ticket_types, organizer_id';

type AnyRecord = Record<string, unknown>;

/** Format a commission as a marketplace label. */
export function commissionLabel(type: CommissionType, value: number): string {
  if (type === 'percentage') return `${Number(value) || 0}%`;
  return `₦${(Number(value) || 0).toLocaleString()}/ticket`;
}

/** Lowest paid ticket price across an event's tiers (0 when free / none). */
function lowestTicketPrice(ticketTypes: unknown): number {
  if (!Array.isArray(ticketTypes)) return 0;
  const prices = ticketTypes
    .map((t) => Number((t as AnyRecord)?.price) || 0)
    .filter((p) => p > 0);
  return prices.length > 0 ? Math.min(...prices) : 0;
}

/** Sum of declared tier capacity (null when no tier declares a capacity → unlimited). */
function tierCapacity(ticketTypes: unknown): number | null {
  if (!Array.isArray(ticketTypes) || ticketTypes.length === 0) return null;
  let total = 0;
  let any = false;
  for (const t of ticketTypes) {
    const tier = t as AnyRecord;
    // Tiers loosely declare capacity under a few possible keys.
    const cap =
      Number(tier?.quantity) ||
      Number(tier?.capacity) ||
      Number(tier?.total_quantity) ||
      Number(tier?.quantity_available) ||
      0;
    if (cap > 0) {
      total += cap;
      any = true;
    }
  }
  return any ? total : null;
}

/** Resolve a human location + city from venue_details. */
function resolveLocation(venue: unknown): { location: string; city: string | null } {
  const v = (venue as AnyRecord) || {};
  const name = (v.name as string) || '';
  const address = (v.address as string) || '';
  const city = (v.city as string) || null;
  const location = name || address || city || 'Virtual';
  return { location, city: city || (name || address ? null : null) };
}

/**
 * Build campaign cards for the public marketplace: all active campaigns whose
 * event is published, not deleted, and in the future. Uses the service-role
 * client (the marketplace is public; we only surface aggregate data).
 *
 * `cap` bounds the fetched set (client-side filtering happens over this set).
 * Never throws — returns [] on error.
 */
export async function getMarketplaceCampaigns(cap = 200): Promise<CampaignCardData[]> {
  try {
    const admin = adminSupabase();
    const nowIso = new Date().toISOString();

    const { data: campaigns, error } = await admin
      .from('referral_campaigns')
      .select('id, subject_id, organizer_id, commission_type, commission_value, status, subject_type')
      .eq('status', 'active')
      .eq('subject_type', 'event_ticket')
      .limit(cap);

    if (error || !campaigns || campaigns.length === 0) {
      if (error) console.error('⚠ amplify: getMarketplaceCampaigns campaigns failed:', error);
      return [];
    }

    const eventIds = Array.from(new Set(campaigns.map((c) => c.subject_id as string)));

    const { data: events } = await admin
      .from('events')
      .select(EVENT_COLUMNS)
      .in('id', eventIds)
      .eq('status', 'published')
      .is('deleted_at', null)
      .gte('start_date', nowIso);

    const eventMap = new Map<string, AnyRecord>();
    for (const e of events ?? []) eventMap.set(e.id as string, e as AnyRecord);

    // Organizer display names.
    const organizerIds = Array.from(
      new Set((events ?? []).map((e) => (e as AnyRecord).organizer_id as string)),
    );
    const orgMap = new Map<string, string>();
    if (organizerIds.length > 0) {
      const { data: profiles } = await admin
        .from('profiles')
        .select('id, full_name, vendor_details')
        .in('id', organizerIds);
      for (const p of profiles ?? []) {
        const vd = ((p as AnyRecord).vendor_details as AnyRecord) || {};
        orgMap.set(
          (p as AnyRecord).id as string,
          (vd.business_name as string) || ((p as AnyRecord).full_name as string) || 'Organizer',
        );
      }
    }

    // Sold counts (active/used tickets) for the candidate events.
    const soldMap = new Map<string, number>();
    if (eventIds.length > 0) {
      const { data: soldRows } = await admin
        .from('tickets')
        .select('event_id')
        .in('event_id', eventIds)
        .in('status', ['active', 'used'])
        .limit(50000);
      for (const r of soldRows ?? []) {
        const id = (r as AnyRecord).event_id as string;
        soldMap.set(id, (soldMap.get(id) ?? 0) + 1);
      }
    }

    const cards: CampaignCardData[] = [];
    for (const c of campaigns) {
      const event = eventMap.get(c.subject_id as string);
      if (!event) continue; // event not published / past / deleted → skip

      const ticketTypes = event.ticket_types;
      const ticketPrice = lowestTicketPrice(ticketTypes);
      const capacity = tierCapacity(ticketTypes);
      const maxAttendees = Number(event.max_attendees) || 0;
      const sold = soldMap.get(event.id as string) ?? 0;

      let ticketsRemaining: number | null = null;
      if (capacity != null) {
        ticketsRemaining = Math.max(0, capacity - sold);
      } else if (maxAttendees > 0) {
        ticketsRemaining = Math.max(0, maxAttendees - sold);
      }

      const { data: countData } = await admin.rpc('campaign_affiliate_count', {
        p_campaign_id: c.id,
      });
      const affiliateCount = Number(countData) || 0;

      const { location, city } = resolveLocation(event.venue_details);
      const cType = (c.commission_type as CommissionType) || 'percentage';
      const cValue = Number(c.commission_value) || 0;

      // Earning potential per ticket: % → price * value/100; fixed → value.
      const earningPotential =
        cType === 'percentage' ? (ticketPrice * cValue) / 100 : cValue;

      cards.push({
        campaignId: c.id as string,
        eventId: event.id as string,
        eventTitle: (event.title as string) || 'Event',
        eventSlug: (event.slug as string) || null,
        featuredImage: (event.featured_image as string) || null,
        category: (event.category as string) || null,
        startDate: (event.start_date as string) || null,
        organizerName: orgMap.get(event.organizer_id as string) || 'Organizer',
        organizerId: event.organizer_id as string,
        commissionType: cType,
        commissionValue: cValue,
        commissionLabel: commissionLabel(cType, cValue),
        ticketPrice,
        location,
        city,
        ticketsRemaining,
        affiliateCount,
        earningPotential: Math.round(earningPotential * 100) / 100,
      });
    }

    return cards;
  } catch (err) {
    console.error('⚠ amplify: getMarketplaceCampaigns threw:', err);
    return [];
  }
}

/**
 * Build campaign cards for a specific set of event ids (Smart Match: recommended
 * events → their active campaigns). Mirrors getMarketplaceCampaigns shape but is
 * scoped + preserves the input ordering. Never throws — returns [] on error.
 */
export async function getCampaignsForEventIds(
  eventIds: string[],
): Promise<CampaignCardData[]> {
  try {
    if (!eventIds || eventIds.length === 0) return [];
    const all = await getMarketplaceCampaigns(200);
    const byEvent = new Map(all.map((c) => [c.eventId, c]));
    const out: CampaignCardData[] = [];
    for (const id of eventIds) {
      const card = byEvent.get(id);
      if (card) out.push(card);
    }
    return out;
  } catch (err) {
    console.error('⚠ amplify: getCampaignsForEventIds threw:', err);
    return [];
  }
}
