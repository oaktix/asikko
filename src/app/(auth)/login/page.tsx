"use client";

import { useState } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import Link from "next/link";
import { Loader2, Eye, EyeOff, MailCheck, Briefcase } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type LoginStep = "login" | "unverified";

function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<LoginStep>("login");
  const [pendingEmail, setPendingEmail] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const message = searchParams.get("message");
  const next = searchParams.get("next");
  const isPro = !!next && next.includes("/professional");
  const supabase = createClient();

  function resolveDestination(role: string | null) {
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
    if (safeNext) return safeNext;
    if (role === "vendor") return "/organizer";
    if (role === "professional") return "/professional";
    if (role === "admin" || role === "super_admin") return "/admin";
    if (role === "staff") return "/scan";
    return "/dashboard";
  }

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const email = (formData.get("email") as string).trim().toLowerCase();
    const password = formData.get("password") as string;

    const { data, error: loginError } = await supabase.auth.signInWithPassword({ email, password });

    if (loginError) {
      // Email not confirmed — resend the verification LINK and show the notice
      if (loginError.message.toLowerCase().includes("email not confirmed")) {
        setPendingEmail(email);
        await supabase.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
        });
        setStep("unverified");
        setLoading(false);
        return;
      }
      setError(loginError.message);
      setLoading(false);
      return;
    }

    if (data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();
      const role = profile?.role || data.user.user_metadata?.role || "user";
      router.push(resolveDestination(role));
      router.refresh();
    }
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

  const [resent, setResent] = useState(false);
  async function handleResendLink() {
    setError(null);
    setResent(false);
    await supabase.auth.resend({
      type: "signup",
      email: pendingEmail,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
    });
    setResent(true);
  }

  // ── Unverified email notice (link-based verification) ───────────────────────
  if (step === "unverified") {
    return (
      <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] max-w-[90vw] h-[400px] bg-indigo-500/10 blur-[120px] rounded-full pointer-events-none -z-10" />

        <Link href="/" className="press flex items-center mb-8 relative z-10">
          <BrandLogo className="h-10 w-auto object-contain" />
        </Link>

        <div className="animate-fade-up w-full max-w-md p-8 relative z-10 rounded-3xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 shadow-xl shadow-black/[0.03] text-center">
          <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500/10 animate-scale-in">
            <MailCheck className="h-8 w-8 text-indigo-500" />
          </div>
          <h1 className="font-heading text-2xl font-extrabold text-zinc-900 dark:text-zinc-100">Verify your email</h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            Your account isn&apos;t verified yet. We sent a verification link to{" "}
            <span className="font-semibold text-zinc-800 dark:text-zinc-200 break-all">{pendingEmail}</span> — tap it, then come back and log in.
          </p>
          <button
            type="button"
            onClick={handleResendLink}
            className="press mt-6 w-full rounded-xl bg-indigo-500 py-3.5 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-600 hover:-translate-y-0.5"
          >
            {resent ? "Link sent again ✓" : "Resend verification link"}
          </button>
          <button
            type="button"
            onClick={() => { setStep("login"); setError(null); setResent(false); }}
            className="mt-3 w-full text-center text-xs font-bold uppercase tracking-wide text-zinc-400 transition-colors hover:text-indigo-500"
          >
            ← Back to log in
          </button>
        </div>
      </div>
    );
  }

  // ── Login form ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6 relative">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-indigo-500/5 blur-[100px] rounded-full pointer-events-none -z-10" />

      <Link href="/" className="flex items-center mb-8 relative z-10 group">
        <BrandLogo className="h-10 w-auto object-contain" />
      </Link>

      <div className="animate-fade-up w-full max-w-md p-8 relative z-10 rounded-2xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 shadow-sm">
        {isPro && (
          <div className="mx-auto mb-4 flex w-fit items-center gap-2 rounded-full bg-indigo-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-indigo-500">
            <Briefcase className="h-3.5 w-3.5" /> Professional workspace
          </div>
        )}
        <h1 className="text-2xl font-bold font-heading mb-2 text-center text-zinc-900 dark:text-zinc-100">
          {isPro ? "Professional sign in" : "Welcome back"}
        </h1>
        <p className="text-zinc-500 text-center mb-8 text-sm">
          {isPro
            ? "Sign in to manage your profile, portfolio & client inquiries."
            : "Enter your details to access your dashboard."}
        </p>

        {message && (
          <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-4 mb-6 text-sm text-indigo-500 text-center">
            {message}
          </div>
        )}

        <GoogleButton onClick={handleGoogle} disabled={loading} label="Continue with Google" />
        <OrDivider />

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Email Address</label>
            <input
              name="email"
              type="email"
              required
              placeholder="name@example.com"
              className="w-full bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-indigo-500 transition-colors text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Password</label>
              <Link href="/forgot-password" className="text-xs font-bold text-indigo-500 hover:text-indigo-600 transition-colors">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                required
                placeholder="••••••••"
                className="w-full bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 rounded-xl pl-4 pr-12 py-3 focus:outline-none focus:border-indigo-500 transition-colors text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {error && <p className="text-red-500 text-xs font-bold text-center mt-2">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="press w-full py-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 hover:-translate-y-0.5 text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 mt-6 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" style={{ animationDuration: "0.6s" }} /> : "Log in"}
          </button>
        </form>

        <div className="mt-8 text-center space-y-3">
          <p className="text-zinc-500 text-sm">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="text-indigo-500 hover:text-indigo-600 font-bold transition-colors">
              Sign up
            </Link>
          </p>
          <p className="text-zinc-400 text-xs">
            Event professional?{" "}
            <Link href="/login?next=/professional" className="text-indigo-500 hover:text-indigo-600 font-bold transition-colors">
              Professional Login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex items-center justify-center font-bold">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
