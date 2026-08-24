import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

/**
 * Admin per-event commission override.
 *
 * POST { eventId, commissionPercent }
 *  - commissionPercent: number 0–100 → set a manual override for this event
 *  - commissionPercent: null        → clear the override; event falls back to
 *                                     the global platform_markup.percentage
 *
 * Role-gated on profiles.role (authoritative), service-role write.
 */
export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const userRole = profile?.role;
    if (userRole !== "admin" && userRole !== "super_admin") {
      return NextResponse.json({ error: "Access Denied" }, { status: 403 });
    }

    let body: { eventId?: string; commissionPercent?: number | null };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { eventId, commissionPercent } = body;
    if (!eventId) {
      return NextResponse.json({ error: "'eventId' is required." }, { status: 400 });
    }

    // null clears the override; otherwise must be a number within 0–100.
    let nextValue: number | null;
    if (commissionPercent === null || commissionPercent === undefined) {
      nextValue = null;
    } else if (typeof commissionPercent === "number" && Number.isFinite(commissionPercent)) {
      if (commissionPercent < 0 || commissionPercent > 100) {
        return NextResponse.json(
          { error: "Commission percent must be between 0 and 100." },
          { status: 400 }
        );
      }
      nextValue = Number(commissionPercent.toFixed(2));
    } else {
      return NextResponse.json(
        { error: "'commissionPercent' must be a number (0–100) or null to clear." },
        { status: 400 }
      );
    }

    const admin = adminSupabase();
    const { error } = await admin
      .from("events")
      .update({ commission_percent: nextValue })
      .eq("id", eventId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, commission_percent: nextValue });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Error processing request";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
