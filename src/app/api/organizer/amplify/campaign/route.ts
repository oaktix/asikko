/**
 * Asikko Amplify — organizer enables / configures a campaign for one of their
 * events. A campaign is a single `referral_campaigns` row keyed by
 * (subject_type='event_ticket', subject_id=eventId).
 *
 * POST { eventId, enabled, commissionType, commissionValue, terms? }
 *   - vendor-gated (authoritative profiles.role === 'vendor')
 *   - verifies the event belongs to the caller
 *   - upserts the campaign: status 'active' when enabled, 'paused' when disabled
 *   - validates commissionValue >= 0; percentage <= 100
 *   - returns the campaign row
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";

async function requireVendor() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  return profile?.role === "vendor" ? user : null; // authoritative role only
}

export async function POST(req: Request) {
  try {
    const user = await requireVendor();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    let body: {
      eventId?: string;
      enabled?: boolean;
      commissionType?: string;
      commissionValue?: number;
      terms?: string | null;
    };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const eventId = body.eventId;
    if (!eventId || typeof eventId !== "string") {
      return NextResponse.json({ error: "eventId is required" }, { status: 400 });
    }

    const enabled = body.enabled !== false; // default to enabling
    const commissionType = body.commissionType === "fixed" ? "fixed" : "percentage";
    const commissionValue = Number(body.commissionValue);

    if (!Number.isFinite(commissionValue) || commissionValue < 0) {
      return NextResponse.json(
        { error: "Commission value must be a number ≥ 0" },
        { status: 400 },
      );
    }
    if (commissionType === "percentage" && commissionValue > 100) {
      return NextResponse.json(
        { error: "Percentage commission cannot exceed 100%" },
        { status: 400 },
      );
    }

    const terms =
      typeof body.terms === "string" && body.terms.trim().length > 0
        ? body.terms.trim().slice(0, 2000)
        : null;

    const admin = adminSupabase();

    // Verify ownership of the event.
    const { data: event } = await admin
      .from("events")
      .select("id, organizer_id")
      .eq("id", eventId)
      .maybeSingle();

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    if (event.organizer_id !== user.id) {
      return NextResponse.json(
        { error: "You can only configure campaigns for your own events" },
        { status: 403 },
      );
    }

    const status = enabled ? "active" : "paused";
    const now = new Date().toISOString();

    // Upsert keyed by (subject_type, subject_id) — there is a unique constraint.
    const { data: campaign, error } = await admin
      .from("referral_campaigns")
      .upsert(
        {
          subject_type: "event_ticket",
          subject_id: eventId,
          organizer_id: user.id,
          commission_type: commissionType,
          commission_value: commissionValue,
          status,
          terms,
          updated_at: now,
        },
        { onConflict: "subject_type,subject_id" },
      )
      .select("*")
      .single();

    if (error || !campaign) {
      console.error("⚠ amplify: campaign upsert failed:", error);
      return NextResponse.json(
        { error: "Could not save the campaign" },
        { status: 500 },
      );
    }

    return NextResponse.json({ campaign });
  } catch (err) {
    console.error("⚠ amplify: campaign route threw:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
