import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { dispatchBulk, organizerUpdateEmail } from "@/lib/notifications";

// Hard cap on per-update fanout. Large follower bases are processed up to this
// limit; anything beyond is dropped for now (noted in the response).
const MAX_RECIPIENTS = 5000;

const TITLE_MAX = 160;
const BODY_MAX = 5000;

export async function POST(req: Request) {
  try {
    const supabase = await createClient();

    // 1. Authenticate.
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Authoritative role gate — organizers only (profiles.role, never metadata).
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, full_name, vendor_details")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role !== "vendor") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 3. Validate input.
    const raw = (await req.json().catch(() => null)) as
      | { title?: unknown; body?: unknown; eventId?: unknown }
      | null;
    if (!raw) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const body = typeof raw.body === "string" ? raw.body.trim() : "";
    const eventId =
      typeof raw.eventId === "string" && raw.eventId.length > 0 ? raw.eventId : null;

    if (!title || !body) {
      return NextResponse.json(
        { error: "Title and message are required." },
        { status: 400 }
      );
    }
    if (title.length > TITLE_MAX) {
      return NextResponse.json(
        { error: `Title must be ${TITLE_MAX} characters or fewer.` },
        { status: 400 }
      );
    }
    if (body.length > BODY_MAX) {
      return NextResponse.json(
        { error: `Message must be ${BODY_MAX} characters or fewer.` },
        { status: 400 }
      );
    }

    // 4. Resolve an optional linked event (must be owned by this organizer).
    let linkedEvent: { id: string; slug: string | null } | null = null;
    if (eventId) {
      const { data: ev } = await supabase
        .from("events")
        .select("id, slug")
        .eq("id", eventId)
        .eq("organizer_id", user.id)
        .maybeSingle();
      if (ev) linkedEvent = ev;
    }

    // 5. Insert the update (published immediately). RLS enforces own-organizer.
    const { data: inserted, error: insertError } = await supabase
      .from("organizer_updates")
      .insert({
        organizer_id: user.id,
        title,
        body,
        event_id: linkedEvent?.id ?? null,
        published_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      console.error("Failed to insert organizer update:", insertError);
      return NextResponse.json(
        { error: "Could not save your update. Please try again." },
        { status: 500 }
      );
    }

    // 6. Fan out to followers — best-effort, never fails the request.
    let recipients = 0;
    try {
      const { data: followers } = await supabase
        .from("follows")
        .select("follower_id")
        .eq("organizer_id", user.id);

      const followerIds = Array.from(
        new Set(
          (followers || [])
            .map((f) => f.follower_id as string)
            .filter((id): id is string => !!id && id !== user.id)
        )
      ).slice(0, MAX_RECIPIENTS);

      recipients = followerIds.length;

      if (followerIds.length > 0) {
        const vendorDetails = (profile?.vendor_details as { business_name?: string }) || {};
        const organizerName =
          vendorDetails.business_name || profile?.full_name || "An organizer you follow";

        const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
        const ctaUrl =
          linkedEvent?.slug
            ? `${siteUrl}/events/${linkedEvent.slug}`
            : `${siteUrl}/organizers/${user.id}`;

        const html = organizerUpdateEmail({ organizerName, title, body, ctaUrl });

        await dispatchBulk(
          followerIds.map((uid) => ({
            userId: uid,
            type: "organizer_update" as const,
            payload: {
              subject: `${organizerName}: ${title}`,
              title,
              body,
              html,
              link: ctaUrl,
            },
          }))
        );
      }
    } catch (fanoutErr) {
      // The update is already saved; a dispatch hiccup must not fail the request.
      console.error("Organizer update fanout error:", fanoutErr);
    }

    return NextResponse.json({ id: inserted.id, recipients });
  } catch (err) {
    console.error("POST /api/organizer/updates error:", err);
    return NextResponse.json(
      { error: "Something went wrong." },
      { status: 500 }
    );
  }
}
