"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { buyerFees, splitFees } from "@/lib/fees";
import type { TicketFormTier } from "@/components/checkout/TicketForm";

const input =
  "mt-1 w-full min-h-12 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-zinc-900 outline-none focus-visible:border-[#FF3D1F] focus-visible:ring-2 focus-visible:ring-[#FF3D1F]/30";
const toSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 40);

export default function SponsorForm(p: { eventId: string; tiers: TicketFormTier[]; feePercent: number; absorbFees: boolean; defaultName: string; siteUrl: string }) {
  const router = useRouter();
  const [tier, setTier] = useState(p.tiers[0].name);
  const [quantity, setQuantity] = useState("10");
  const [name, setName] = useState(p.defaultName);
  const [slug, setSlug] = useState("");
  const [message, setMessage] = useState("");
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qty = Number(quantity) || 0;
  const subtotal = (p.tiers.find((t) => t.name === tier)?.base ?? 0) * qty;
  const fees = buyerFees(subtotal, p.feePercent, p.absorbFees);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sponsorships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_id: p.eventId,
          tier_name: tier,
          quantity: qty,
          sponsor_name: name,
          slug: slug || name,
          message,
          accept_terms: terms,
        }),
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
    <form onSubmit={submit} className="space-y-5">
      <label className="block text-sm font-bold">
        Ticket type
        <select value={tier} onChange={(e) => setTier(e.target.value)} className={input}>
          {p.tiers.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name} (₦{(t.base ?? t.price).toLocaleString()})
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-bold">
        How many people?
        <input required type="number" inputMode="numeric" min={1} max={500} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className={input} />
      </label>
      <label className="block text-sm font-bold">
        Your name or company
        <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={input} />
      </label>
      <label className="block text-sm font-bold">
        Your link
        <input value={slug} autoCapitalize="none" onChange={(e) => setSlug(toSlug(e.target.value))} placeholder={toSlug(name) || "your-name"} className={input} />
        <span className="mt-1 block break-all text-xs font-normal text-zinc-500">
          {p.siteUrl}/gift/{slug || toSlug(name) || "your-name"}. If it&apos;s taken, we&apos;ll add a few characters.
        </span>
      </label>
      <label className="block text-sm font-bold">
        Message (optional)
        <textarea maxLength={300} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Enjoy the show!" className={input} />
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input required type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#FF3D1F]" />
        <span>I understand that unclaimed tickets expire when the event starts and aren&apos;t refunded.</span>
      </label>
      <div className="flex items-center justify-between border-t border-zinc-200 pt-4">
        <span className="text-sm font-bold text-zinc-600">Total{fees > 0 && <span className="block font-normal">Includes ₦{fees.toLocaleString()} in fees</span>}</span>
        <span className="font-heading text-2xl font-extrabold">₦{splitFees(subtotal, p.feePercent, p.absorbFees).total.toLocaleString()}</span>
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-[#E02C10]">{error}</p>}
      <button disabled={busy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D1F] font-bold text-white disabled:opacity-60">
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />} Continue to payment
      </button>
    </form>
  );
}
