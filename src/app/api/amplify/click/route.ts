/**
 * Asikko Amplify — referral click recording (attribution analytics).
 *
 * Best-effort, fire-and-forget endpoint called by the event page client when a
 * `?ref=<code>` is present. Resolves the affiliate membership via the
 * `affiliate_by_code` helper and inserts a `referral_clicks` row using the
 * service role. The visitor's IP is HASHED (never stored raw); the user-agent
 * string is stored truncated for device/browser analytics.
 *
 * ALWAYS returns 204 — a click-tracking hiccup must never surface to the user.
 */
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "crypto";
import { NextResponse, type NextRequest } from "next/server";

const NO_CONTENT = new NextResponse(null, { status: 204 });

/** Salted, non-reversible hash — never store the raw IP / UA. */
function hash(value: string): string {
  const salt = process.env.CRON_SECRET ?? "amplify";
  return createHash("sha256").update(`${salt}:${value}`).digest("base64").slice(0, 32);
}

async function record(code: string | null, req: NextRequest): Promise<void> {
  try {
    if (!code) return;

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      getSupabaseSecretKey(),
    );

    // Resolve the active affiliate membership for this code (ref OR promo).
    const { data: resolved } = await supabase.rpc("affiliate_by_code", { p_code: code });
    const membership = Array.isArray(resolved) ? resolved[0] : resolved;
    if (!membership?.campaign_affiliate_id) return;

    const ua = req.headers.get("user-agent") ?? "";
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "";

    await supabase.from("referral_clicks").insert({
      campaign_affiliate_id: membership.campaign_affiliate_id,
      ref_code: code,
      visitor_hash: ip || ua ? hash(`${ip}|${ua}`) : null,
      ip_hash: ip ? hash(ip) : null,
      user_agent: ua ? ua.slice(0, 255) : null,
    });
  } catch (err) {
    console.error("⚠ amplify: click recording failed (non-fatal):", err);
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  let code: string | null = null;
  try {
    const body = await req.json();
    code = typeof body?.code === "string" ? body.code.trim() : null;
  } catch {
    code = null;
  }
  await record(code, req);
  return NO_CONTENT;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const code = req.nextUrl.searchParams.get("code");
  await record(code ? code.trim() : null, req);
  return NO_CONTENT;
}
