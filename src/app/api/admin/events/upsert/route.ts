import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

/**
 * POST /api/admin/events/upsert
 *
 * Super-admin / admin event create OR update using the service-role client
 * so that RLS does not block cross-organiser edits.
 *
 * Body shape:
 *   { eventId?: string, payload: EventPayload }
 *
 * If eventId is absent a new event is inserted with organizer_id = caller's user.id.
 * If eventId is present the existing event is updated (no organizer_id change).
 */
export async function POST(req: Request) {
  try {
    // ── 1. Auth check ────────────────────────────────────────────────────────
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    // Authoritative server-side role only — never trust client-settable user_metadata.
    const userRole = profile?.role;
    if (userRole !== "admin" && userRole !== "super_admin") {
      return NextResponse.json({ error: "Access Denied" }, { status: 403 });
    }

    // ── 2. Parse body ────────────────────────────────────────────────────────
    const body = await req.json();
    const { eventId, payload } = body as {
      eventId?: string;
      payload: Record<string, unknown>;
    };

    if (!payload) {
      return NextResponse.json(
        { error: "Missing 'payload' in request body." },
        { status: 400 }
      );
    }

    // ── 3. Service-role client (bypasses RLS) ────────────────────────────────
    const supabaseAdmin = createAdminSupabase(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      getSupabaseSecretKey()
    );

    // ── 3a. FlexPay per-tier allocation validation (defense in depth) ────────
    // Mirrors the client-side checks in EventCreationWizard. `flexpay_allocation`
    // null/undefined = UNLIMITED. When set it must be a non-negative integer,
    // must not exceed the tier capacity, and (on update) must not be reduced
    // below the slots already in use (query-derived via flexpay_allocation_used).
    const allowFlexpay = (payload as { allow_flexpay?: boolean }).allow_flexpay;
    const ticketTypes = (payload as {
      ticket_types?: Array<{
        name?: string;
        capacity?: number | null;
        flexpay_allocation?: number | null;
      }>;
    }).ticket_types;

    if (allowFlexpay !== false && Array.isArray(ticketTypes)) {
      for (const t of ticketTypes) {
        const alloc = t.flexpay_allocation;
        if (alloc === null || alloc === undefined) continue; // unlimited

        if (typeof alloc !== "number" || !Number.isInteger(alloc) || alloc < 0) {
          return NextResponse.json(
            {
              error: `FlexPay allocation for "${t.name || "Unnamed Tier"}" must be a whole number of 0 or more.`,
            },
            { status: 400 }
          );
        }
        if (typeof t.capacity === "number" && alloc > t.capacity) {
          return NextResponse.json(
            {
              error: `FlexPay allocation for "${t.name || "Unnamed Tier"}" (${alloc}) can't exceed its tier capacity (${t.capacity}).`,
            },
            { status: 400 }
          );
        }
        // Reduce-not-below-used (update only). Fails open on RPC error.
        if (eventId && t.name) {
          const { data: used, error: usedError } = await supabaseAdmin.rpc(
            "flexpay_allocation_used",
            { p_event_id: eventId, p_ticket_type_name: t.name }
          );
          if (!usedError && typeof used === "number" && alloc < used) {
            return NextResponse.json(
              {
                error: `Allocation for "${t.name}" can't be below ${used} — that many FlexPay slots are already in use.`,
              },
              { status: 400 }
            );
          }
        }
      }
    }

    if (eventId) {
      // ── Update ──────────────────────────────────────────────────────────
      const { error } = await supabaseAdmin
        .from("events")
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq("id", eventId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, eventId });
    } else {
      // ── Insert ──────────────────────────────────────────────────────────
      const { data: inserted, error } = await supabaseAdmin
        .from("events")
        .insert({ ...payload, organizer_id: user.id })
        .select("id")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, eventId: inserted.id });
    }
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Error processing request";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
