import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { dispatchBulk } from "@/lib/notifications";
import type { DispatchInput, NotificationChannel } from "@/lib/notifications";
import { NextResponse } from "next/server";

/**
 * Admin push/in-app/email broadcast.
 *
 * Reuses the existing Asikko Pulse dispatcher (dispatchBulk). The dispatcher
 * gates each user's push on notification_preferences (category opt-out + quiet
 * hours) and email on profiles.email_notifications, and logs every send to
 * notification_history — we do NOT re-implement any of that here.
 *
 * Never returns recipient emails/PII — only counts.
 */

export const dynamic = "force-dynamic";

// Hard cap so a single broadcast can't run unbounded (dispatchBulk loops
// sequentially; this protects against route timeouts). Larger audiences are a
// future batching/queue concern (see TODO at the bottom).
const MAX_RECIPIENTS = 5000;

const ALLOWED_CHANNELS: NotificationChannel[] = ["push", "in_app", "email"];
const TITLE_MAX = 80;
const BODY_MAX = 300;

type AudienceType = "all" | "event" | "test";

/** Mirror of authorizeAdmin() in src/app/api/admin/email-campaigns/route.ts. */
async function authorizeAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { user: null, allowed: false };
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  // Authoritative role from profiles only — never trust user_metadata.
  const role = profile?.role;
  return { user, allowed: role === "admin" || role === "super_admin" };
}

interface BroadcastBody {
  title?: unknown;
  body?: unknown;
  link?: unknown;
  channels?: unknown;
  audience?: { type?: unknown; eventId?: unknown };
  dryRun?: unknown;
}

export async function POST(req: Request) {
  const { user, allowed } = await authorizeAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let parsed: BroadcastBody;
  try {
    parsed = (await req.json()) as BroadcastBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // ── Validate content ──
  const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
  const body = typeof parsed.body === "string" ? parsed.body.trim() : "";
  if (!title || !body) {
    return NextResponse.json(
      { error: "Title and body are required." },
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
      { error: `Body must be ${BODY_MAX} characters or fewer.` },
      { status: 400 }
    );
  }

  const link =
    typeof parsed.link === "string" && parsed.link.trim()
      ? parsed.link.trim()
      : undefined;

  // ── Validate channels (non-empty subset of push/in_app/email) ──
  const rawChannels = Array.isArray(parsed.channels) ? parsed.channels : [];
  const channels = rawChannels.filter(
    (c): c is NotificationChannel =>
      typeof c === "string" &&
      (ALLOWED_CHANNELS as string[]).includes(c)
  );
  // Dedupe.
  const uniqueChannels = Array.from(new Set(channels));
  const finalChannels: NotificationChannel[] =
    uniqueChannels.length > 0 ? uniqueChannels : ["push", "in_app"];

  // ── Validate audience ──
  const audienceType = parsed.audience?.type as AudienceType | undefined;
  if (
    audienceType !== "all" &&
    audienceType !== "event" &&
    audienceType !== "test"
  ) {
    return NextResponse.json(
      { error: "audience.type must be one of: all, event, test." },
      { status: 400 }
    );
  }
  const eventId =
    typeof parsed.audience?.eventId === "string"
      ? parsed.audience.eventId
      : undefined;
  if (audienceType === "event" && !eventId) {
    return NextResponse.json(
      { error: "audience.eventId is required when audience.type is 'event'." },
      { status: 400 }
    );
  }

  const dryRun = parsed.dryRun === true;

  // ── Resolve recipient user IDs (deduped) via the service-role client ──
  const admin = adminSupabase();
  let recipientIds: string[] = [];
  let truncated = false;

  try {
    if (audienceType === "test") {
      recipientIds = [user.id];
    } else if (audienceType === "event") {
      // Distinct attendees actually holding a live ticket for this event.
      const { data, error } = await admin
        .from("tickets")
        .select("holder_id, buyer_id")
        .eq("event_id", eventId!)
        .in("status", ["active", "used"]);
      if (error) throw error;
      const ids = new Set<string>();
      for (const row of data ?? []) {
        const id =
          (row as { holder_id: string | null; buyer_id: string | null })
            .holder_id ??
          (row as { holder_id: string | null; buyer_id: string | null })
            .buyer_id;
        if (id) ids.add(id);
      }
      recipientIds = Array.from(ids);
    } else {
      // "all" — every registered profile. Cap at MAX_RECIPIENTS.
      const { data, error } = await admin
        .from("profiles")
        .select("id")
        .limit(MAX_RECIPIENTS + 1);
      if (error) throw error;
      const ids = (data ?? []).map((r) => (r as { id: string }).id);
      if (ids.length > MAX_RECIPIENTS) {
        truncated = true;
        recipientIds = ids.slice(0, MAX_RECIPIENTS);
      } else {
        recipientIds = ids;
      }
    }
  } catch (err) {
    console.error("⚠ broadcast: failed to resolve recipients:", err);
    return NextResponse.json(
      { error: "Failed to resolve recipients." },
      { status: 500 }
    );
  }

  // Defensive cap for the event audience too.
  if (recipientIds.length > MAX_RECIPIENTS) {
    truncated = true;
    recipientIds = recipientIds.slice(0, MAX_RECIPIENTS);
  }

  const recipientCount = recipientIds.length;

  // ── Dry run: report the resolved count, send nothing ──
  if (dryRun) {
    return NextResponse.json({ ok: true, recipientCount, truncated });
  }

  if (recipientCount === 0) {
    return NextResponse.json(
      { error: "No recipients matched the selected audience." },
      { status: 400 }
    );
  }

  // ── Send via the shared dispatcher (never throws; loops sequentially) ──
  const inputs: DispatchInput[] = recipientIds.map((userId) => ({
    userId,
    type: "admin_broadcast",
    channels: finalChannels,
    payload: {
      title,
      body,
      link,
      data: { broadcast: true, sentBy: user.id },
    },
  }));

  await dispatchBulk(inputs);

  return NextResponse.json({ ok: true, sent: recipientCount, truncated });
}
