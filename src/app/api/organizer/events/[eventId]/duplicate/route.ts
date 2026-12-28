import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Duplicate an event as a draft.
 *
 * POST /api/organizer/events/[eventId]/duplicate
 *   Copies title/slug(unique)/description/type/venue/virtual details, ticket
 *   types, promo codes, featured image, gallery, video, category, tags and
 *   pricing. Clears: sold counts (ticket types quantities reset to their
 *   configured capacity), dates, and any live-sale state. Status → draft.
 *
 * Auth: the event's organizer (or an admin).
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey(),
  );

  const { data: source } = await admin
    .from("events")
    .select("*")
    .eq("id", eventId)
    .maybeSingle();
  if (!source) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";
  if (source.organizer_id !== user.id && !isAdmin) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  // Unique slug: "my-event" → "my-event-copy" (append -2, -3, … on collision).
  let slug = `${source.slug}-copy`;
  for (let i = 2; ; i++) {
    const { data: clash } = await admin
      .from("events")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    if (!clash) break;
    slug = `${source.slug}-copy-${i}`;
  }

  // Reset ticket-type sale state: keep structure + capacity, zero sold counts.
  const ticketTypes = (source.ticket_types ?? []).map((t: Record<string, unknown>) => ({
    ...t,
    sold_count: 0,
    is_closed: false,
  }));

  const { data: copy, error } = await admin
    .from("events")
    .insert({
      title: `${source.title} (Copy)`,
      slug,
      description: source.description,
      type: source.type,
      venue_details: source.venue_details,
      virtual_details: source.virtual_details,
      timezone: source.timezone ?? "Africa/Lagos",
      pricing_type: source.pricing_type,
      ticket_types: ticketTypes,
      promo_codes: [],
      max_attendees: source.max_attendees,
      requires_approval: source.requires_approval,
      enable_waitlist: source.enable_waitlist,
      featured_image: source.featured_image,
      gallery_images: source.gallery_images,
      video_url: source.video_url,
      category: source.category,
      tags: source.tags,
      status: "draft",
      organizer_id: source.organizer_id,
      absorb_fees: source.absorb_fees ?? false,
      allow_flexpay: source.allow_flexpay ?? true,
      registration_fields: source.registration_fields,
      custom_message: source.custom_message,
    })
    .select("id, slug, title")
    .single();

  if (error) {
    console.error("Event duplicate error:", error);
    return NextResponse.json({ error: "Could not duplicate event" }, { status: 500 });
  }

  return NextResponse.json({ success: true, event: copy }, { status: 201 });
}