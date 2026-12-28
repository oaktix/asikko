"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { subdomainProblem } from "@/lib/sites/domain";

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 50);

export default function BuyWebsite(p: { eventId: string; suggested: string; rootDomain: string; price: number }) {
  const router = useRouter();
  const [sub, setSub] = useState(() => clean(p.suggested).replace(/-+$/, ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buy = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = subdomainProblem(sub);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/organizer/sites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_id: p.eventId, subdomain: sub }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push(`/pay/${data.reference}`);
    } catch (err) {
      setError((err as Error).message || "Something went wrong. Please try again.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={buy} className="max-w-2xl space-y-6 rounded-[20px] border border-white/10 bg-[#16181A] p-5 sm:p-8">
      <div>
        <h2 className="font-heading text-2xl font-black text-white">Give this event its own website</h2>
        <ul className="mt-4 space-y-2 text-sm text-zinc-300">
          {["Templates you can edit without code", "Schedule, speakers, gallery, sponsors and questions", "Tickets sold on the page", "Its own web address"].map((x) => (
            <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3D1F]" aria-hidden /> {x}</li>
          ))}
        </ul>
      </div>
      <label className="block text-sm font-bold text-white">
        Choose your address
        <span className="mt-2 flex items-center rounded-xl border border-white/15 bg-black pr-4 focus-within:border-[#FF3D1F]">
          <input
            value={sub}
            onChange={(e) => { setSub(clean(e.target.value)); setError(null); }}
            autoCapitalize="none"
            spellCheck={false}
            className="min-h-12 min-w-0 flex-1 bg-transparent px-4 text-white outline-none"
          />
          <span className="shrink-0 text-sm font-normal text-zinc-400">.{p.rootDomain}</span>
        </span>
        <span className="mt-1 block text-xs font-normal text-zinc-400">Choose carefully. It can&apos;t be changed after payment.</span>
      </label>
      {error && <p role="alert" className="text-sm font-semibold text-[#FF3D1F]">{error}</p>}
      <div className="flex flex-col gap-4 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-white">
          <span className="font-heading text-3xl font-black">₦{p.price.toLocaleString()}</span>
          <span className="block text-xs text-zinc-400">One-time payment for this event</span>
        </p>
        <button disabled={busy} className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#FF3D1F] px-8 font-bold text-white disabled:opacity-60">
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />} Continue to payment
        </button>
      </div>
    </form>
  );
}
