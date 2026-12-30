import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { countSold } from "@/lib/checkout/quote";
import type { DepartureTier } from "@/lib/transport/departures";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Change one departure's fares, capacity or whether a fare is closed. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = adminSupabase();
  const { data: departure } = await admin
    .from("event_departures")
    .select("id, event_id, status, tiers")
    .eq("id", id)
    .maybeSingle();
  if (!departure) return fail("Departure not found", 404);
  const owned = await getOwnedEvent(departure.event_id as string);
  if (!owned) return fail("Departure not found", 404);
  if (departure.status !== "scheduled") return fail("This departure is cancelled, so its fares can't change.", 409);

  const body = await req.json().catch(() => ({}));
  const changes = Array.isArray(body.tiers) ? (body.tiers as Array<Record<string, unknown>>) : [];
  if (changes.length === 0) return fail("Nothing to change.");

  const current = (departure.tiers ?? []) as DepartureTier[];
  const next: DepartureTier[] = [];
  for (const tier of current) {
    const change = changes.find((c) => c.name === tier.name);
    if (!change) {
      next.push(tier);
      continue;
    }
    const price = Number(change.price ?? tier.price);
    if (!Number.isFinite(price) || price < 0) return fail(`Enter a valid fare for ${tier.name}.`);

    let capacity: number | null = tier.capacity === undefined ? null : tier.capacity === null ? null : Number(tier.capacity);
    if ("capacity" in change) {
      if (change.capacity === null || change.capacity === "") {
        capacity = null;
      } else {
        const n = Number(change.capacity);
        // Blank means no limit. Zero is refused: the stock check reads 0 as unlimited.
        if (!Number.isInteger(n) || n < 1) return fail(`Enter at least 1 seat for ${tier.name}, or leave it blank for no limit.`);
        capacity = n;
      }
    }
    if (capacity !== null && capacity > 0) {
      const sold = await countSold(admin, departure.event_id as string, tier.name, id);
      if (capacity < sold) return fail(`${tier.name} already has ${sold} tickets sold, so capacity can't go below that.`);
    }

    next.push({
      ...tier,
      price,
      capacity,
      is_closed: typeof change.is_closed === "boolean" ? change.is_closed : tier.is_closed === true,
    });
  }

  const { error } = await admin
    .from("event_departures")
    .update({ tiers: next, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return fail("Couldn't save. Please try again.", 500);
  return NextResponse.json({ success: true });
}
