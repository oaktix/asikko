"use client";

import { useState } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import Link from "next/link";
import { User, Store, Briefcase, Loader2, Eye, EyeOff, MailCheck, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Step = "form" | "sent";

export default function SignupPage() {
  const [step, setStep] = useState<Step>("form");
  const [sentEmail, setSentEmail] = useState("");
  const [redirectTo, setRedirectTo] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"user" | "vendor" | "professional">("user");
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  async function handleSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const email = (formData.get("email") as string).trim().toLowerCase();
    const password = formData.get("password") as string;
    const fullName = formData.get("fullName") as string;
    const businessName = formData.get("businessName") as string;
    const businessBio = formData.get("businessBio") as string;
    const phone = (formData.get("phone") as string | null)?.trim() || "";

    const isProfessionalSignup = role === "professional";
    // Self-service signup can ONLY create an attendee ("user") or organiser ("vendor").
    // admin / super_admin are assigned out-of-band (server-side) — never via this form.
    const resolvedRole = role === "vendor" ? "vendor" : "user";

    const dest = isProfessionalSignup
      ? "/professionals/register"
      : resolvedRole === "vendor"
      ? "/organizer"
      : "/dashboard";
    const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(dest)}`;

    const { data, error: signupError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        data: {
          full_name: fullName,
          role: resolvedRole,
          ...(phone ? { phone } : {}),
          ...(resolvedRole === "vendor" && {
            vendor_details: { business_name: businessName, bio: businessBio, verified: true },
          }),
        },
      },
    });

    if (signupError) {
      setError(signupError.message);
      setLoading(false);
      return;
    }

    // Edge case: confirmations disabled -> session returned immediately.
    if (data.session && data.user) {
      await supabase.from("profiles").upsert({
        id: data.user.id,
        full_name: fullName,
        role: resolvedRole,
        ...(phone ? { phone } : {}),
      });
      window.location.href = dest;
      return;
    }

    setSentEmail(email);
    setRedirectTo(emailRedirectTo);
    setLoading(false);
    setStep("sent");
  }

  async function handleResend() {
    if (!sentEmail) return;
    setResent(false);
    setError(null);
    await supabase.auth.resend({
      type: "signup",
      email: sentEmail,
      options: { emailRedirectTo: redirectTo },
    });
    setResent(true);
  }

  const roles = [
    { key: "user" as const, icon: User, label: "Attendee" },
    { key: "vendor" as const, icon: Store, label: "Organizer" },
    { key: "professional" as const, icon: Briefcase, label: "Pro" },
  ];

  return (
    <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Ambient brand glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] max-w-[90vw] h-[400px] bg-indigo-500/10 blur-[120px] rounded-full pointer-events-none -z-10" />

      <Link href="/" className="press flex items-center mb-8 relative z-10">
        <BrandLogo className="h-10 w-auto object-contain" />
      </Link>

      <div className="animate-fade-up w-full max-w-md p-7 sm:p-8 relative z-10 rounded-3xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 shadow-xl shadow-black/[0.03]">
        {step === "sent" ? (
          <div className="text-center">
            <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500/10 animate-scale-in">
              <MailCheck className="h-8 w-8 text-indigo-500" />
            </div>
            <h1 className="font-heading text-2xl font-extrabold text-zinc-900 dark:text-zinc-100">Check your email</h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              We sent a verification link to{" "}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200 break-all">{sentEmail}</span>. Tap it to
              activate your ASIKKO account.
            </p>
            <button
              type="button"
              onClick={handleResend}
              className="press mt-6 w-full rounded-xl bg-indigo-500 py-3.5 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-600 hover:-translate-y-0.5"
            >
              {resent ? "Link sent again ✓" : "Resend link"}
            </button>
            <button
              type="button"
              onClick={() => { setStep("form"); setError(null); setResent(false); }}
              className="mt-3 w-full text-center text-xs font-bold uppercase tracking-wide text-zinc-400 transition-colors hover:text-indigo-500"
            >
              ← Use a different email
            </button>
          </div>
        ) : (
          <>
            <h1 className="font-heading text-2xl font-extrabold mb-2 text-center text-zinc-900 dark:text-zinc-100">Create your account</h1>
            <p className="text-zinc-500 dark:text-zinc-400 text-center mb-7 text-sm">Join ASIKKO to start booking or hosting events.</p>

            <form onSubmit={handleSignup} className="space-y-4">
              {/* Role selector */}
              <div className="grid grid-cols-3 gap-2.5 mb-5">
                {roles.map((r) => {
                  const active = role === r.key;
                  return (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => setRole(r.key)}
                      className={`press flex flex-col items-center gap-2 p-4 rounded-2xl border transition-all duration-200 ${
                        active
                          ? "bg-indigo-500/10 border-indigo-500 text-indigo-500 shadow-sm shadow-indigo-500/10"
                          : "bg-white dark:bg-zinc-950 border-[#E0DAD0] dark:border-white/10 text-zinc-500 dark:text-zinc-400 hover:border-indigo-500/40"
                      }`}
                    >
                      <r.icon className="w-6 h-6" />
                      <span className="text-xs font-bold">{r.label}</span>
                    </button>
                  );
                })}
              </div>

              <Field label="Full Name">
                <input name="fullName" type="text" required placeholder="John Doe" className={inputCls} />
              </Field>
              <Field label="Email Address">
                <input name="email" type="email" required placeholder="name@example.com" className={inputCls} />
              </Field>
              <Field label="Password">
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    className={`${inputCls} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </Field>
              <Field label={<>Phone Number <span className="text-red-400">*</span></>}>
                <input name="phone" type="tel" required placeholder="+2348012345678" className={inputCls} />
                <p className="text-[11px] text-zinc-400 mt-1.5">Used for notifications and account verification.</p>
              </Field>

              {role === "vendor" && (
                <div className="space-y-4 pt-1 animate-fade-up">
                  <Field label="Business Name">
                    <input name="businessName" type="text" required placeholder="The Event Co." className={inputCls} />
                  </Field>
                  <Field label="Short Bio">
                    <textarea name="businessBio" placeholder="Tell us about your events..." className={`${inputCls} min-h-[100px]`} />
                  </Field>
                </div>
              )}

              {error && <p className="text-red-500 text-xs font-bold text-center">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="press w-full py-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 hover:-translate-y-0.5 text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 mt-2 disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" style={{ animationDuration: "0.6s" }} /> : <>Create account <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>

            <p className="mt-7 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Already have an account?{" "}
              <Link href="/login" className="font-bold text-indigo-500 hover:text-indigo-600 transition-colors">Log in</Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

const inputCls =
  "w-full bg-white dark:bg-zinc-950 border border-[#E0DAD0] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400";

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">{label}</label>
      {children}
    </div>
  );
}
