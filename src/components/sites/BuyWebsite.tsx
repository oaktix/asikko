"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { subdomainProblem } from "@/lib/sites/domain";
import { chargeFor } from "@/lib/fees";

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 50);

/** Choose the address, then pay. `price` is null when it's already paid for. */
export default function BuyWebsite(p: { eventId: string; suggested: string; rootDomain: string; price: number | null; yearly: boolean }) {
  const router = useRouter();
  const [sub, setSub] = useState(() => clean(p.suggested).replace(/-+$/, ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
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
      if (data.reference) router.push(`/pay/${data.reference}`);
      else window.location.reload();
    } catch (err) {
      setError((err as Error).message || "Something went wrong. Please try again.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5 text-zinc-900 dark:text-white">
      {p.price !== null && (
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          {p.yearly
            ? "This puts your route website online for one year. You can keep editing it for free, and we'll email you before it needs renewing."
            : "Pay once to put this website online. It stays up until 60 days after your event, and you can keep editing it for free."}
        </p>
      )}
      <label className="block text-sm font-bold">
        Website address
        <span className="mt-1 flex items-center rounded-xl border border-zinc-300 pr-3 focus-within:border-[#FF3D1F] dark:border-white/15">
          <input
            value={sub}
            onChange={(e) => { setSub(clean(e.target.value)); setError(null); }}
            autoCapitalize="none"
            spellCheck={false}
            className="min-h-12 min-w-0 flex-1 bg-transparent px-4 outline-none"
          />
          <span className="shrink-0 text-sm font-normal text-zinc-500">.{p.rootDomain}</span>
        </span>
        <span className="mt-1 block text-xs font-normal text-zinc-500">Choose carefully. It can&apos;t be changed after payment.</span>
      </label>
      {error && <p role="alert" className="text-sm font-semibold text-[#C2250C] dark:text-[#FF7A63]">{error}</p>}
      <button disabled={busy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D1F] font-bold text-white disabled:opacity-60">
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
        {p.price === null ? "Save address" : `Pay ₦${chargeFor(p.price).toLocaleString()}`}
      </button>
      {p.price !== null && <p className="text-center text-xs text-zinc-500">₦{p.price.toLocaleString()} plus ₦{(chargeFor(p.price) - p.price).toLocaleString()} payment fee. After paying, come back here and click Publish.</p>}
    </form>
  );
}
