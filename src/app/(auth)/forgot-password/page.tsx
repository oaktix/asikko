"use client";

import { useState } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import Link from "next/link";
import { Loader2, ArrowLeft, Mail, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "sent">("email");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  async function sendLink(target: string) {
    return supabase.auth.resetPasswordForEmail(target, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
  }

  async function handleSendLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const formData = new FormData(e.currentTarget);
    const emailValue = (formData.get("email") as string).trim().toLowerCase();
    setEmail(emailValue);

    const { error: resetError } = await sendLink(emailValue);
    if (resetError) { setError(resetError.message); setLoading(false); return; }
    setLoading(false);
    setStep("sent");
  }

  async function handleResend() {
    setResent(false);
    await sendLink(email);
    setResent(true);
  }

  return (
    <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] max-w-[90vw] h-[400px] bg-indigo-500/10 blur-[120px] rounded-full pointer-events-none -z-10" />

      <Link href="/" className="press flex items-center mb-8 relative z-10">
        <BrandLogo className="h-10 w-auto object-contain" />
      </Link>

      <div className="animate-fade-up w-full max-w-md p-8 relative z-10 rounded-3xl bg-white dark:bg-zinc-900 border border-[#E0DAD0] dark:border-white/10 shadow-xl shadow-black/[0.03]">
        {step === "email" ? (
          <>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center flex-shrink-0">
                <Mail className="w-5 h-5 text-indigo-500" />
              </div>
              <div>
                <h1 className="text-xl font-bold font-heading text-zinc-900 dark:text-zinc-100">Forgot password?</h1>
                <p className="text-zinc-500 text-xs">We&apos;ll email you a secure reset link.</p>
              </div>
            </div>

            <form onSubmit={handleSendLink} className="space-y-5">
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Email Address</label>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="name@example.com"
                  className="w-full bg-white dark:bg-zinc-950 border border-[#E0DAD0] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400"
                />
              </div>

              {error && <p className="text-red-500 text-xs font-bold text-center">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="press w-full py-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 hover:-translate-y-0.5 text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" style={{ animationDuration: "0.6s" }} /> : "Send reset link"}
              </button>
            </form>
          </>
        ) : (
          <div className="text-center">
            <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500/10 animate-scale-in">
              <MailCheck className="h-8 w-8 text-indigo-500" />
            </div>
            <h1 className="font-heading text-2xl font-extrabold text-zinc-900 dark:text-zinc-100">Check your email</h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              We sent a password-reset link to <span className="font-semibold text-zinc-800 dark:text-zinc-200 break-all">{email}</span>. Tap it to choose a new password.
            </p>
            <button
              type="button"
              onClick={handleResend}
              className="press mt-6 w-full rounded-xl bg-indigo-500 py-3.5 font-bold text-white shadow-lg shadow-indigo-500/20 transition-all hover:bg-indigo-600 hover:-translate-y-0.5"
            >
              {resent ? "Link sent again ✓" : "Resend link"}
            </button>
          </div>
        )}

        <div className="mt-6 text-center">
          <Link href="/login" className="inline-flex items-center gap-2 text-zinc-500 hover:text-indigo-500 font-bold text-xs uppercase tracking-wide transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
