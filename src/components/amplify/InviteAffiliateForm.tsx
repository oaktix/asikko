"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Mail, UserPlus } from "lucide-react";

/**
 * Asikko Amplify — invite someone to become an affiliate on a campaign (client).
 * Posts to /api/organizer/amplify/invite which emails a join link.
 */
export default function InviteAffiliateForm({
  campaignId,
  compact,
}: {
  campaignId: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(!compact);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Enter an email address.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/organizer/amplify/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, name: name.trim(), email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Could not send the invitation.");
        setLoading(false);
        return;
      }
      toast.success(`Invitation sent to ${email.trim()}.`);
      setName("");
      setEmail("");
      if (compact) setOpen(false);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    "w-full px-3 py-2 rounded-lg border border-[#E0DAD0] dark:border-white/10 bg-white dark:bg-zinc-900 text-sm outline-none focus:border-[#FF3D1F] focus:ring-1 focus:ring-[#FF3D1F] transition-all";

  if (compact && !open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold border border-[#E0DAD0] dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-[#FF3D1F]/40 hover:text-[#FF3D1F] transition-colors"
      >
        <UserPlus className="w-3.5 h-3.5" /> Invite affiliate
      </button>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col sm:flex-row gap-2 sm:items-end"
    >
      <div className="flex-1">
        <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
          Name (optional)
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Their name"
          className={`mt-1 ${inputCls}`}
        />
      </div>
      <div className="flex-1">
        <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
          Email
        </label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="affiliate@email.com"
          className={`mt-1 ${inputCls}`}
        />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl text-sm font-bold text-white shadow-sm transition-all active:scale-[0.97] disabled:opacity-60 shrink-0"
        style={{ background: "linear-gradient(135deg,#FF3D1F,#E02C10)" }}
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
        Invite
      </button>
    </form>
  );
}
