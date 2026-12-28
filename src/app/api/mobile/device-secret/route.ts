/**
 * GET /api/mobile/device-secret  (auth-gated)
 *
 * Returns a per-user secret the PWA derives its local AES-GCM device key from
 * (see `lib/mobile/security/crypto.ts`). The secret is computed deterministically
 * server-side as HMAC-SHA256(userId, MOBILE_KEY_SECRET) so it is:
 *   - stable per user (the same device key re-derives across sessions/devices),
 *   - never stored anywhere in plaintext (recomputed on demand),
 *   - bound to the authenticated session (only the logged-in user can fetch it),
 *   - rotatable by rotating MOBILE_KEY_SECRET server-side.
 *
 * Env:
 *   MOBILE_KEY_SECRET — server secret for the HMAC. Deliberately independent of
 *   the Supabase keys, so rotating those never invalidates offline data. If it
 *   is absent the route 503s and the client keeps its local random secret
 *   (graceful — encryption still works, just device-local).
 *
 * Never cached (no-store) and never logged.
 */
import { NextResponse } from "next/server";
import { createHmac } from "crypto";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const serverSecret = process.env.MOBILE_KEY_SECRET;

  if (!serverSecret) {
    // No server secret configured — client falls back to its local secret.
    return NextResponse.json(
      { error: "Device secret unavailable" },
      { status: 503 }
    );
  }

  // Deterministic, per-user, never stored. Domain-separated to avoid reuse.
  const secret = createHmac("sha256", serverSecret)
    .update(`asikko-device-key-v1:${user.id}`)
    .digest("base64");

  return NextResponse.json(
    { secret },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
