import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  // Same-site paths only: "@evil.com" or "//evil.com" would leave the site.
  const requested = searchParams.get("next") ?? "";
  const next = /^\/(?![\/\\])/.test(requested) ? requested : "/dashboard";

  // Password recovery always lands on the reset-password form regardless of
  // what "next" was set to.  This avoids problems where the redirectTo URL
  // with query-params doesn't exactly match the Supabase allow-list entry.
  const destination = type === "recovery" ? "/reset-password" : next;

  const supabase = await createClient();

  // PKCE flow — magic link / OAuth / email confirmation / password recovery
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // On email confirmation, ensure a profiles row exists. Create it only
      // if missing, and CLAMP the self-service role to the allow-list
      // user/vendor/professional — admin and super_admin can never be granted
      // from client-supplied metadata.
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: existing } = await supabase
          .from("profiles")
          .select("id")
          .eq("id", user.id)
          .maybeSingle();
        if (!existing) {
          const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
          const SELF_ROLES = ["user", "vendor", "professional"] as const;
          const safeRole = SELF_ROLES.includes(meta.role as (typeof SELF_ROLES)[number])
            ? (meta.role as string)
            : "user";
          const fullName = (meta.full_name as string) ?? null;
          await supabase.from("profiles").insert({
            id: user.id,
            full_name: fullName,
            role: safeRole,
            ...(meta.phone ? { phone: meta.phone as string } : {}),
          });
        }
      }
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  // Token-hash flow — password recovery links (non-PKCE / token_hash format)
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash, type });
    if (!error) {
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=Invalid or expired link`);
}
