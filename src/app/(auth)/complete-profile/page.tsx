"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BrandLogo from "@/components/layout/BrandLogo";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Wizard, Field, TextInput } from "@/components/ui/wizard";

// Destination for a given role once the profile is complete. Mirrors the
// resolveDestination map used on the login page.
function destFor(role: string | null): string {
  if (role === "vendor") return "/organizer";
  if (role === "professional") return "/professional";
  if (role === "admin" || role === "super_admin") return "/admin";
  if (role === "staff") return "/scan";
  return "/dashboard";
}

/**
 * Post-OAuth profile completion. Google gives us email + name but never a phone
 * number, so a fresh Google sign-up lands here to fill the gap. Resilient when
 * visited directly: if the profile already has a phone, it redirects onward.
 */
export default function CompleteProfilePage() {
  const supabase = createClient();
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login?next=/complete-profile");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, full_name, phone")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      // Already complete (has a phone) — skip straight to the destination.
      if (profile?.phone) {
        router.replace(destFor(profile.role));
        return;
      }

      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      setRole(profile?.role ?? "user");
      setFullName(
        profile?.full_name ??
          (meta.full_name as string) ??
          (meta.name as string) ??
          "",
      );
      setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [router, supabase]);

  async function handleComplete() {
    setSubmitting(true);
    setError(null);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.replace("/login?next=/complete-profile");
      return;
    }

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ full_name: fullName.trim(), phone: phone.trim() })
      .eq("id", user.id);

    if (updateError) {
      setError(updateError.message);
      setSubmitting(false);
      return;
    }

    // Mirror the phone onto the auth user so it stays in sync with metadata.
    await supabase.auth.updateUser({ data: { full_name: fullName.trim(), phone: phone.trim() } });

    window.location.href = destFor(role);
  }

  return (
    <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] max-w-[90vw] h-[400px] bg-indigo-500/10 blur-[120px] rounded-full pointer-events-none -z-10" />

      <Link href="/" className="press flex items-center mb-8 relative z-10">
        <BrandLogo className="h-10 w-auto object-contain" />
      </Link>

      <div className="animate-fade-up w-full max-w-md p-7 sm:p-8 relative z-10 rounded-3xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 shadow-xl shadow-black/[0.04] overflow-hidden">
        {!ready ? (
          <div className="flex items-center justify-center py-10 text-zinc-400">
            <Loader2 className="h-6 w-6 animate-spin" style={{ animationDuration: "0.6s" }} />
          </div>
        ) : (
          <Wizard
            submitting={submitting}
            submitLabel="Finish"
            onComplete={handleComplete}
            steps={[
              {
                key: "details",
                title: "Almost there",
                subtitle: "Confirm your name and add a phone number so we can reach you.",
                validate: () => {
                  if (fullName.trim().length < 2) return "Please enter your full name.";
                  if (phone.trim().length < 7) return "Enter a valid phone number.";
                  return null;
                },
                render: () => (
                  <div className="space-y-4">
                    <Field label="Full name" required htmlFor="cp-name">
                      <TextInput
                        id="cp-name"
                        autoFocus
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="John Doe"
                      />
                    </Field>
                    <Field label="Phone number" required htmlFor="cp-phone" hint="Used for notifications & verification.">
                      <TextInput
                        id="cp-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+2348012345678"
                      />
                    </Field>
                    {error && <p className="text-center text-xs font-bold text-red-500">{error}</p>}
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}
