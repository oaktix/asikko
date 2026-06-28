"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, X, Loader2 } from "lucide-react";

interface Props {
  token: string;
  /** When false, the recipient is not signed in — we explain that accepting
   *  will auto-create / use an account for the invited email. */
  isLoggedIn: boolean;
  recipientEmail: string;
}

export default function TransferAcceptActions({ token, isLoggedIn, recipientEmail }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [done, setDone] = useState<"accepted" | "declined" | null>(null);

  const act = async (kind: "accept" | "decline") => {
    setBusy(kind);
    try {
      const res = await fetch(`/api/tickets/transfer/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Something went wrong. Please try again.");
        setBusy(null);
        return;
      }
      if (kind === "accept") {
        setDone("accepted");
        toast.success("Ticket accepted! It's yours now. 🎟️");
        // Give the toast a beat, then send them to their tickets.
        setTimeout(() => router.push("/dashboard/tickets"), 1200);
      } else {
        setDone("declined");
        toast.success("Transfer declined.");
      }
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  if (done === "accepted") {
    return (
      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-4 text-center text-emerald-400 font-bold text-sm">
        ✓ Ticket accepted. Taking you to your tickets…
      </div>
    );
  }
  if (done === "declined") {
    return (
      <div className="rounded-xl bg-zinc-500/10 border border-zinc-500/20 p-4 text-center text-zinc-400 font-bold text-sm">
        You declined this transfer.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!isLoggedIn && (
        <p className="text-xs text-zinc-400 leading-relaxed text-center">
          Accepting will set up (or use) an ASIKKO account for{" "}
          <span className="font-semibold text-zinc-200">{recipientEmail}</span> so you can manage
          this ticket. Prefer to sign in first?{" "}
          <a
            href={`/login?next=${encodeURIComponent(
              `/tickets/transfer/accept?token=${token}`,
            )}`}
            className="text-orange-400 font-semibold hover:underline"
          >
            Sign in
          </a>
          .
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          onClick={() => act("accept")}
          disabled={busy !== null}
          className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold text-sm transition-colors"
        >
          {busy === "accept" ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Check className="w-4 h-4" />
          )}
          Accept ticket
        </button>
        <button
          onClick={() => act("decline")}
          disabled={busy !== null}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-50 text-zinc-300 font-bold text-sm transition-colors"
        >
          {busy === "decline" ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <X className="w-4 h-4" />
          )}
          Decline
        </button>
      </div>
    </div>
  );
}
