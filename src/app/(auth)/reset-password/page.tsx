"use client";

import { useEffect, useState } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import Link from "next/link";
import { Loader2, ShieldCheck, Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

export default function ResetPasswordPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  // This page only makes sense after the code was verified on the
  // forgot-password step, which stashes email + code + signature in
  // sessionStorage. Anyone landing here cold gets bounced back to the flow.
  const [flowState, setFlowState] = useState<"checking" | "ok" | "missing">("checking");
  const [credentials, setCredentials] = useState<{ email: string; code: string; signature: string } | null>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    const email = sessionStorage.getItem("reset_email");
    const code = sessionStorage.getItem("reset_code");
    const signature = sessionStorage.getItem("reset_sig");
    if (email && code && signature) {
      setCredentials({ email, code, signature });
      setFlowState("ok");
    } else {
      setFlowState("missing");
    }
  }, []);

  async function handleReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!credentials) {
      setFlowState("missing");
      return;
    }
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      setLoading(false);
      return;
    }

    try {
      // Applied server-side via the admin API — no recovery session needed.
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...credentials, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Couldn't update the password right now. Please try again.");
        setLoading(false);
        return;
      }

      ["reset_email", "reset_code", "reset_sig"].forEach((k) => sessionStorage.removeItem(k));

      // Log the user straight in with their new credentials — no trip back to
      // the login page. A failed sign-in is surfaced instead of silently
      // bouncing off the dashboard auth gate.
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: credentials.email,
        password,
      });
      if (signInError) {
        setError(
          "Your password was updated, but automatic sign-in failed (" +
            signInError.message +
            "). Please log in with your new password."
        );
        setLoading(false);
        setTimeout(() => router.push("/login"), 4000);
        return;
      }

      setSuccess(true);
      setLoading(false);
      // Refresh so server components see the fresh session cookie, then move.
      router.refresh();
      setTimeout(() => {
        router.replace("/dashboard");
      }, 1500);
    } catch {
      setError("Something went wrong. Please check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6 relative">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-[#FF3D1F]/5 blur-[100px] rounded-full pointer-events-none -z-10" />

      <Link href="/" className="flex items-center mb-8 relative z-10 group">
        <BrandLogo className="h-10 w-auto object-contain" />
      </Link>

      <div className="animate-fade-up w-full max-w-md p-8 relative z-10 rounded-2xl bg-white dark:bg-zinc-900 border border-[#FF3D1F] dark:border-white/10 shadow-sm">
        {flowState === "checking" ? (
          <div className="flex flex-col items-center text-center py-8">
            <Loader2 className="w-6 h-6 animate-spin text-[#FF3D1F]" />
            <p className="text-zinc-500 text-sm mt-3">Checking your session…</p>
          </div>
        ) : flowState === "missing" ? (
          <div className="text-center py-4">
            <h2 className="text-xl font-bold font-heading text-zinc-900 mb-2">Session expired</h2>
            <p className="text-zinc-500 text-sm mb-5">
              Your password reset session isn&apos;t active. Start the flow again to get a fresh code.
            </p>
            <Link
              href="/forgot-password"
              className="inline-block w-full py-3.5 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold transition-all"
            >
              Back to forgot password
            </Link>
          </div>
        ) : success ? (
          <div className="flex flex-col items-center text-center py-4">
            <div className="w-16 h-16 rounded-full bg-DAFB71 flex items-center justify-center mb-4 border border-bamboo-200">
              <ShieldCheck className="w-8 h-8 text-DAFB71" />
            </div>
            <h2 className="text-xl font-bold font-heading text-zinc-900 mb-2">Password Reset Successful!</h2>
            <p className="text-zinc-500 text-sm">Your password has been securely updated. Logging you in now...</p>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold font-heading mb-2 text-center text-zinc-900 dark:text-zinc-100">Set new password</h1>
            <p className="text-zinc-500 text-center mb-8 text-sm">
              New password for <span className="font-semibold break-all">{credentials?.email}</span>.
            </p>

            <form onSubmit={handleReset} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">New Password</label>
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    className="w-full bg-white dark:bg-zinc-950 border border-[#FF3D1F] dark:border-white/10 rounded-xl pl-4 pr-12 py-3 focus:outline-none focus:border-[#FF3D1F] transition-colors text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400"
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

              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Confirm New Password</label>
                <div className="relative">
                  <input
                    name="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    className="w-full bg-white dark:bg-zinc-950 border border-[#FF3D1F] dark:border-white/10 rounded-xl pl-4 pr-12 py-3 focus:outline-none focus:border-[#FF3D1F] transition-colors text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  >
                    {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {error && <p className="text-[#FF3D1F] text-xs font-bold text-center mt-2">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold transition-all active:scale-[0.98] flex items-center justify-center gap-2 shadow-lg shadow-[#FF3D1F]/10 mt-6 cursor-pointer"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Reset Password"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
