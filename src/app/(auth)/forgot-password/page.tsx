"use client";

import { useEffect, useRef, useState } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ArrowLeft, Mail, ShieldCheck, KeyRound } from "lucide-react";

const CODE_LENGTH = 6;

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [resent, setResent] = useState(false);

  // 6-digit code state
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [verifying, setVerifying] = useState(false);
  const codeRefs = useRef<Array<HTMLInputElement | null>>([]);

  const router = useRouter();

  // Resend cooldown ticker.
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  function startCooldown(seconds = 60) {
    setCooldown(seconds);
  }

  async function sendResetCode(target: string): Promise<string | null> {
    // Server route mints a 6-digit code on our side (always six digits) and
    // delivers it through Resend — no Supabase token, no magic link.
    try {
      const res = await fetch("/api/auth/send-reset-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: target }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return data.error || "Couldn't send the reset email. Try again.";
      sessionStorage.setItem("reset_sig", data.signature);
      return null;
    } catch {
      return "Network error. Check your connection and try again.";
    }
  }

  /** Step 1 → confirm the email belongs to an account, then send the code. */
  async function handleEmailSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const formData = new FormData(e.currentTarget);
    const emailValue = (formData.get("email") as string).trim().toLowerCase();
    setEmail(emailValue);

    try {
      // Honest check per product spec: only existing accounts proceed.
      const res = await fetch("/api/auth/check-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
      if (!data.exists) {
        throw new Error("No ASIKKO account found with that email.");
      }

      const resetError = await sendResetCode(emailValue);
      if (resetError) throw new Error(resetError);

      setDigits(Array(CODE_LENGTH).fill(""));
      setStep("otp");
      startCooldown(60);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  /** Step 2 → verify the 6-digit reset code, then hand off to reset form. */
  async function handleVerify(code?: string) {
    const token = (code ?? digits.join("")).trim();
    if (token.length !== CODE_LENGTH || verifying) return;

    setVerifying(true);
    setError(null);
    try {
      const signature = sessionStorage.getItem("reset_sig");
      const res = await fetch("/api/auth/verify-reset-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: token, signature }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "That code is invalid or has expired. Request a new one.");
      }
      // Code verified — carry it + signature into the reset step.
      sessionStorage.setItem("reset_email", email);
      sessionStorage.setItem("reset_code", token);
      router.replace("/reset-password");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed. Try again.");
      setVerifying(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0) return;
    setError(null);
    const resetError = await sendResetCode(email);
    if (!resetError) {
      setResent(true);
      startCooldown(60);
    } else {
      setError(resetError);
    }
  }

  function setDigit(index: number, raw: string) {
    const char = raw.replace(/\D/g, "").slice(-1);
    setDigits((prev) => {
      const next = [...prev];
      next[index] = char;
      return next;
    });
    if (char && index < CODE_LENGTH - 1) {
      codeRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
    if (e.key === "Enter") {
      void handleVerify();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, CODE_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(CODE_LENGTH).fill("");
    pasted.split("").forEach((c, i) => (next[i] = c));
    setDigits(next);
    codeRefs.current[Math.min(pasted.length, CODE_LENGTH - 1)]?.focus();
  }

  return (
    <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] max-w-[90vw] h-[400px] bg-[#FF3D1F]/10 blur-[120px] rounded-full pointer-events-none -z-10" />

      <Link href="/" className="press flex items-center mb-8 relative z-10">
        <BrandLogo className="h-10 w-auto object-contain" />
      </Link>

      <div className="animate-fade-up w-full max-w-md p-8 relative z-10 rounded-3xl bg-white dark:bg-zinc-900 border border-[#FF3D1F] dark:border-white/10 shadow-xl shadow-black/[0.03]">
        {step === "email" ? (
          <>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-[#FF3D1F]/10 flex items-center justify-center flex-shrink-0">
                <Mail className="w-5 h-5 text-[#FF3D1F]" />
              </div>
              <div>
                <h1 className="text-xl font-bold font-heading text-zinc-900 dark:text-zinc-100">Forgot password?</h1>
                <p className="text-zinc-500 text-xs">We&apos;ll email you a 6-digit reset code.</p>
              </div>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-5">
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Email Address</label>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="name@example.com"
                  className="w-full bg-white dark:bg-zinc-950 border border-[#FF3D1F] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-[#FF3D1F] focus:ring-2 focus:ring-[#FF3D1F]/15 transition-all text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400"
                />
              </div>

              {error && <p className="text-[#FF3D1F] text-xs font-bold text-center">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="press w-full py-3.5 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] hover:-translate-y-0.5 text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#FF3D1F]/20 disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" style={{ animationDuration: "0.6s" }} /> : "Send reset code"}
              </button>
            </form>
          </>
        ) : (
          <div>
            <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-[#FF3D1F]/10 animate-scale-in">
              <KeyRound className="h-8 w-8 text-[#FF3D1F]" />
            </div>
            <h1 className="font-heading text-2xl font-extrabold text-zinc-900 dark:text-zinc-100 text-center">Enter your code</h1>
            <p className="mt-2 mb-6 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400 text-center">
              We sent a 6-digit code to{" "}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200 break-all">{email}</span>.
              Type it below to continue.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleVerify();
              }}
              className="space-y-5"
            >
              <div className="flex justify-between gap-2" onPaste={handlePaste}>
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      codeRefs.current[i] = el;
                    }}
                    value={d}
                    onChange={(e) => setDigit(i, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(i, e)}
                    inputMode="numeric"
                    autoComplete={i === 0 ? "one-time-code" : "off"}
                    maxLength={1}
                    aria-label={`Digit ${i + 1}`}
                    className="press w-full h-14 text-center text-2xl font-extrabold bg-white dark:bg-zinc-950 border border-[#FF3D1F] dark:border-white/10 rounded-xl focus:outline-none focus:border-[#FF3D1F] focus:ring-2 focus:ring-[#FF3D1F]/20 transition-all text-zinc-900 dark:text-zinc-100"
                  />
                ))}
              </div>

              {error && <p className="text-[#FF3D1F] text-xs font-bold text-center">{error}</p>}

              <button
                type="submit"
                disabled={verifying || digits.join("").length !== CODE_LENGTH}
                className="press w-full py-3.5 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] hover:-translate-y-0.5 text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#FF3D1F]/20 disabled:opacity-60 disabled:hover:translate-y-0"
              >
                {verifying ? (
                  <Loader2 className="w-5 h-5 animate-spin" style={{ animationDuration: "0.6s" }} />
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" /> Verify code
                  </>
                )}
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  ["reset_sig", "reset_code", "reset_email"].forEach((k) => sessionStorage.removeItem(k));
                  setStep("email");
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-[#FF3D1F] font-bold transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Wrong email?
              </button>
              <button
                type="button"
                onClick={handleResend}
                disabled={cooldown > 0}
                className="font-bold text-[#FF3D1F] hover:text-[#E02C10] transition-colors disabled:text-zinc-400 disabled:cursor-not-allowed cursor-pointer"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 text-center">
          <Link href="/login" className="inline-flex items-center gap-2 text-zinc-500 hover:text-[#FF3D1F] font-bold text-xs uppercase tracking-wide transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
