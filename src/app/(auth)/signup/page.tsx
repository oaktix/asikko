"use client";

import { useState } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  User, Store, Briefcase, Loader2, Eye, EyeOff, MailCheck, ArrowRight, ArrowLeft, Check,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";

type RoleKey = "user" | "vendor" | "professional";

const ROLES: { key: RoleKey; icon: React.ElementType; label: string; blurb: string }[] = [
  { key: "user", icon: User, label: "Attendee", blurb: "Discover events & buy tickets" },
  { key: "vendor", icon: Store, label: "Organizer", blurb: "Sell tickets & run events" },
  { key: "professional", icon: Briefcase, label: "Professional", blurb: "Get hired for events" },
];

const variants = {
  enter: (dir: number) => ({ x: dir > 0 ? 56 : -56, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -56 : 56, opacity: 0 }),
};

export default function SignupPage() {
  const supabase = createClient();
  const [role, setRole] = useState<RoleKey>("user");
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState(1);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessBio, setBusinessBio] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [resent, setResent] = useState(false);

  const steps: string[] =
    role === "vendor"
      ? ["role", "name", "email", "password", "phone", "business"]
      : ["role", "name", "email", "password", "phone"];
  const current = steps[stepIndex];
  const progress = Math.round((stepIndex / (steps.length - 1)) * 100);

  function go(next: number) {
    setError(null);
    setDirection(next > stepIndex ? 1 : -1);
    setStepIndex(next);
  }

  function validate(): string | null {
    switch (current) {
      case "name": return fullName.trim().length >= 2 ? null : "Please enter your full name.";
      case "email": return /\S+@\S+\.\S+/.test(email) ? null : "Enter a valid email address.";
      case "password": return password.length >= 6 ? null : "Password must be at least 6 characters.";
      case "phone": return phone.trim().length >= 7 ? null : "Enter a valid phone number.";
      case "business": return businessName.trim().length >= 2 ? null : "Please enter your business name.";
      default: return null;
    }
  }

  async function handleNext(e?: React.FormEvent) {
    e?.preventDefault();
    const err = validate();
    if (err) { setError(err); return; }
    if (stepIndex < steps.length - 1) { go(stepIndex + 1); return; }
    await submit();
  }

  async function submit() {
    setLoading(true);
    setError(null);
    // "professional" is now a first-class role (parallel to vendor), not clamped
    // to "user". Allowed self-assignable roles: user, vendor, professional.
    const resolvedRole = role === "vendor" ? "vendor" : role === "professional" ? "professional" : "user";
    const dest =
      resolvedRole === "professional"
        ? "/professionals/register"
        : resolvedRole === "vendor"
        ? "/organizer"
        : "/dashboard";
    const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(dest)}`;

    const { data, error: signupError } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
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

    if (signupError) { setError(signupError.message); setLoading(false); return; }
    if (data.session && data.user) {
      await supabase.from("profiles").upsert({ id: data.user.id, full_name: fullName, role: resolvedRole, ...(phone ? { phone } : {}) });
      window.location.href = dest;
      return;
    }
    setLoading(false);
    setSent(true);
  }

  async function handleGoogle() {
    setError(null);
    setLoading(true);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=/complete-profile` },
    });
    if (oauthError) { setError(oauthError.message); setLoading(false); }
  }

  async function handleResend() {
    setResent(false);
    const dest = role === "vendor" ? "/organizer" : role === "professional" ? "/professionals/register" : "/dashboard";
    await supabase.auth.resend({
      type: "signup",
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(dest)}` },
    });
    setResent(true);
  }

  return (
    <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] max-w-[90vw] h-[400px] bg-indigo-500/10 blur-[120px] rounded-full pointer-events-none -z-10" />

      <Link href="/" className="press flex items-center mb-8 relative z-10">
        <BrandLogo className="h-10 w-auto object-contain" />
      </Link>

      <div className="animate-fade-up w-full max-w-md p-7 sm:p-8 relative z-10 rounded-3xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 shadow-xl shadow-black/[0.04] overflow-hidden">
        {sent ? (
          <div className="text-center">
            <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500/10 animate-scale-in">
              <MailCheck className="h-8 w-8 text-indigo-500" />
            </div>
            <h1 className="font-heading text-2xl font-extrabold">Check your email</h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              We sent a verification link to <span className="font-semibold text-zinc-800 dark:text-zinc-200 break-all">{email}</span>. Tap it to activate your ASIKKO account.
            </p>
            <button onClick={handleResend} className="press mt-6 w-full rounded-xl bg-indigo-500 py-3.5 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-600 hover:-translate-y-0.5">
              {resent ? "Link sent again ✓" : "Resend link"}
            </button>
            <Link href="/login" className="mt-3 block text-xs font-bold uppercase tracking-wide text-zinc-400 transition-colors hover:text-indigo-500">Back to log in</Link>
          </div>
        ) : (
          <>
            {/* Progress */}
            <div className="mb-6 flex items-center gap-3">
              {stepIndex > 0 && (
                <button onClick={() => go(stepIndex - 1)} aria-label="Back" className="press grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]">
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <div className="h-1.5 flex-1 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <motion.div className="h-full rounded-full bg-indigo-500" animate={{ width: `${progress}%` }} transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }} />
              </div>
              <span className="text-[11px] font-bold tabular-nums text-zinc-400">{stepIndex + 1}/{steps.length}</span>
            </div>

            <AnimatePresence mode="wait" custom={direction} initial={false}>
              <motion.div
                key={current}
                custom={direction}
                variants={variants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
              >
                {current === "role" && (
                  <div>
                    <h1 className="font-heading text-2xl font-extrabold">Join ASIKKO</h1>
                    <p className="mt-1 mb-5 text-sm text-zinc-500 dark:text-zinc-400">First — how will you use ASIKKO?</p>
                    <GoogleButton onClick={handleGoogle} disabled={loading} label="Sign up with Google" />
                    <OrDivider />
                    <div className="space-y-3">
                      {ROLES.map((r) => {
                        const active = role === r.key;
                        return (
                          <button
                            key={r.key}
                            onClick={() => { setRole(r.key); setDirection(1); setTimeout(() => setStepIndex(1), 120); }}
                            className={`press w-full flex items-center gap-4 rounded-2xl border p-4 text-left transition-all ${
                              active ? "border-indigo-500 bg-indigo-500/10" : "border-[#E0DAD0] dark:border-white/10 hover:border-indigo-500/40"
                            }`}
                          >
                            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${active ? "bg-indigo-500 text-white" : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500"}`}>
                              <r.icon className="h-5 w-5" />
                            </span>
                            <span className="flex-1">
                              <span className="block font-bold text-zinc-900 dark:text-zinc-100">{r.label}</span>
                              <span className="block text-xs text-zinc-500 dark:text-zinc-400">{r.blurb}</span>
                            </span>
                            <ArrowRight className="h-4 w-4 text-zinc-300 dark:text-zinc-600" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {current === "name" && (
                  <StepForm title="What's your name?" subtitle="So we know what to call you." onSubmit={handleNext}>
                    <input autoFocus value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="John Doe" className={inputCls} />
                  </StepForm>
                )}
                {current === "email" && (
                  <StepForm title="Your email address" subtitle="We'll send a verification link here." onSubmit={handleNext}>
                    <input autoFocus type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={inputCls} />
                  </StepForm>
                )}
                {current === "password" && (
                  <StepForm title="Create a password" subtitle="At least 6 characters." onSubmit={handleNext}>
                    <div className="relative">
                      <input autoFocus type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className={`${inputCls} pr-12`} />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>
                  </StepForm>
                )}
                {current === "phone" && (
                  <StepForm title="Phone number" subtitle="Used for notifications & verification." onSubmit={handleNext}>
                    <input autoFocus type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2348012345678" className={inputCls} />
                  </StepForm>
                )}
                {current === "business" && (
                  <StepForm title="About your events" subtitle="Tell attendees who you are." onSubmit={handleNext}>
                    <input autoFocus value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Business name" className={inputCls} />
                    <textarea value={businessBio} onChange={(e) => setBusinessBio(e.target.value)} placeholder="Short bio (optional)" className={`${inputCls} mt-3 min-h-[90px]`} />
                  </StepForm>
                )}
              </motion.div>
            </AnimatePresence>

            {error && <p className="mt-3 text-center text-xs font-bold text-red-500">{error}</p>}

            {current !== "role" && (
              <button
                onClick={() => handleNext()}
                disabled={loading}
                className="press mt-5 w-full py-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 hover:-translate-y-0.5 text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-5 w-5 animate-spin" style={{ animationDuration: "0.6s" }} />
                  : stepIndex === steps.length - 1 ? <>Create account <Check className="h-4 w-4" /></>
                  : <>Continue <ArrowRight className="h-4 w-4" /></>}
              </button>
            )}

            <p className="mt-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Already have an account? <Link href="/login" className="font-bold text-indigo-500 hover:text-indigo-600">Log in</Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

const inputCls =
  "w-full bg-white dark:bg-zinc-950 border border-[#E0DAD0] dark:border-white/10 rounded-xl px-4 py-3.5 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400";

function StepForm({ title, subtitle, children, onSubmit }: { title: string; subtitle: string; children: React.ReactNode; onSubmit: (e: React.FormEvent) => void }) {
  return (
    <form onSubmit={onSubmit}>
      <h1 className="font-heading text-2xl font-extrabold">{title}</h1>
      <p className="mt-1 mb-5 text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>
      {children}
      <button type="submit" className="sr-only" aria-hidden tabIndex={-1}>Continue</button>
    </form>
  );
}
