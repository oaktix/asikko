"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import type { TicketFormField } from "@/components/checkout/TicketForm";

const input =
  "mt-1 w-full min-h-12 rounded-xl border border-zinc-300 bg-white px-4 text-zinc-900 outline-none focus-visible:border-[#FF3D1F] focus-visible:ring-2 focus-visible:ring-[#FF3D1F]/30";

export default function ClaimForm({ slug, fields }: { slug: string; fields: TicketFormField[] }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (done) {
    return (
      <div role="status" className="text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-[#3D6B4A]" aria-hidden />
        <h2 className="mt-3 text-xl font-extrabold">The ticket is yours</h2>
        <p className="mt-1 text-sm text-zinc-600">We sent it to {email}. Show the QR code at the door.</p>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/sponsorships/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, name, email, registration: answers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setDone(true);
    } catch (err) {
      setError((err as Error).message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-bold">
        Full name
        <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={input} />
      </label>
      <label className="block text-sm font-bold">
        Email
        <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} className={input} />
      </label>
      {fields.map((f) => (
        <label key={f.key} className="block text-sm font-bold">
          {f.label}
          {f.type === "select" ? (
            <select required={f.required} value={answers[f.key] ?? ""} onChange={(e) => setAnswers({ ...answers, [f.key]: e.target.value })} className={input}>
              <option value="">Choose</option>
              {f.options?.map((o) => <option key={o}>{o}</option>)}
            </select>
          ) : (
            <input type={f.type} required={f.required} value={answers[f.key] ?? ""} onChange={(e) => setAnswers({ ...answers, [f.key]: e.target.value })} className={input} />
          )}
        </label>
      ))}
      {error && <p role="alert" className="text-sm font-semibold text-[#E02C10]">{error}</p>}
      <button disabled={busy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D1F] font-bold text-white disabled:opacity-60">
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />} Claim my free ticket
      </button>
    </form>
  );
}
