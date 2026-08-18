"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, HeartHandshake, CheckCircle2 } from "lucide-react";
import Progress from "@/components/ui/Progress";
import Button from "@/components/ui/Button";

const NGN = (n: number) =>
  `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

const loadTransactpayScript = (): Promise<boolean> =>
  new Promise((resolve) => {
    const w = window as unknown as { CheckoutNS?: unknown };
    if (w.CheckoutNS) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://payment-web-sdk.transactpay.ai/v1/checkout";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

interface Preview {
  holderName: string | null;
  eventTitle: string;
  eventBanner: string | null;
  paid: number;
  total: number;
  remaining: number;
  percent: number;
  deadline: string;
}

export default function RiderPayPanel({ token }: { token: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [riderName, setRiderName] = useState("");
  const [riderEmail, setRiderEmail] = useState("");
  const [amount, setAmount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch(`/api/flexpay/rider/${token}`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(json.error || "Link unavailable");
        setPreview(json);
        setAmount(Math.round(json.remaining * 100) / 100);
      })
      .catch((err) => setError((err as Error).message || "Couldn't load this link"));
  }, [token]);

  const remaining = useMemo(() => preview?.remaining ?? 0, [preview]);
  const validAmount = amount > 0 && amount <= remaining + 0.01;

  const pay = async () => {
    setError(null);
    if (!preview) return;
    if (!riderName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(riderEmail.trim())) {
      setError("Please enter your name and a valid email so the ticket holder knows who helped.");
      return;
    }
    if (!validAmount) {
      setError(`Enter between ₦1 and ${NGN(remaining)}.`);
      return;
    }
    setLoading(true);
    try {
      const ok = await loadTransactpayScript();
      if (!ok) throw new Error("Couldn't load the secure payment window. Please retry.");

      const res = await fetch(`/api/flexpay/rider/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Math.round(amount * 100) / 100, rider_name: riderName.trim(), rider_email: riderEmail.trim().toLowerCase() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start payment.");

      const reference: string = data.reference;
      const parts = riderName.trim().split(/\s+/);

      const w = window as unknown as {
        CheckoutNS: { PaymentCheckout: new (o: Record<string, unknown>) => { init: () => void } };
      };
      const checkout = new w.CheckoutNS.PaymentCheckout({
        firstName: parts[0] || "Rider",
        lastName: parts.slice(1).join(" ") || "",
        mobile: "09000000000",
        country: "NG",
        email: riderEmail.trim().toLowerCase(),
        currency: "NGN",
        amount: data.amount,
        reference,
        merchantReference: reference,
        description: `Contribution to ${preview.eventTitle}`,
        apiKey: process.env.NEXT_PUBLIC_TRANSACTPAY_PUBLIC_KEY || "",
        encryptionKey: process.env.NEXT_PUBLIC_TRANSACTPAY_ENCRYPTION_KEY || "",
        onCompleted: (d: { status?: string }) => {
          if (d?.status?.toLowerCase() === "successful") setDone(true);
          else setError("Payment status: " + (d?.status || "Failed"));
        },
        onClose: () => setLoading(false),
        onError: () => setError("Payment error occurred. Please try again."),
      });
      checkout.init();
    } catch (err) {
      setError((err as Error).message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  if (error && !preview) {
    return (
      <div className="p-8 text-center">
        <p className="font-bold text-zinc-700">{error}</p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="p-8 text-center space-y-3">
        <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
        <p className="font-bold text-xl text-zinc-900">Payment received — thank you!</p>
        <p className="text-sm text-zinc-500">
          Your contribution has been added to {preview?.eventTitle}. The ticket holder can see who helped.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {preview?.eventBanner && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview.eventBanner} alt="" className="w-full h-40 object-cover rounded-2xl" />
      )}

      <div className="space-y-1.5">
        <p className="text-sm font-bold text-indigo-600">You&apos;re helping {preview?.holderName ?? "a friend"} pay for</p>
        <h1 className="text-2xl font-bold font-heading text-zinc-900 leading-tight">{preview?.eventTitle}</h1>
      </div>

      <div className="rounded-2xl border border-indigo-100 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 p-4 space-y-3">
        <Progress value={preview?.percent ?? 0} />
        <div className="flex justify-between text-xs">
          <span className="font-bold text-indigo-700 dark:text-indigo-300">{preview?.percent ?? 0}% paid</span>
          <span className="text-zinc-500">{NGN(preview?.paid ?? 0)} of {NGN(preview?.total ?? 0)}</span>
        </div>
        <p className="text-xs text-zinc-500">Remaining balance: <span className="font-bold text-zinc-800 dark:text-zinc-100">{NGN(remaining)}</span></p>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Your name</label>
          <input
            value={riderName}
            onChange={(e) => setRiderName(e.target.value)}
            placeholder="e.g. Aunty Ngozi"
            className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 text-zinc-800 dark:text-zinc-100"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Your email</label>
          <input
            value={riderEmail}
            onChange={(e) => setRiderEmail(e.target.value)}
            type="email"
            placeholder="you@example.com"
            className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 text-zinc-800 dark:text-zinc-100"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Amount you&apos;re contributing</label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 font-bold">₦</span>
            <input
              type="number"
              inputMode="decimal"
              min={1}
              max={remaining || undefined}
              value={Number.isFinite(amount) ? amount : ""}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl pl-8 pr-4 py-3 focus:outline-none focus:border-indigo-500 text-zinc-800 dark:text-zinc-100 font-bold"
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setAmount(Math.min(1000, remaining))} className="text-[11px] font-bold text-indigo-700 bg-indigo-100 dark:bg-indigo-500/20 px-2.5 py-1 rounded-full hover:bg-indigo-200 transition">₦1,000</button>
            <button type="button" onClick={() => setAmount(remaining)} className="text-[11px] font-bold text-indigo-700 bg-indigo-100 dark:bg-indigo-500/20 px-2.5 py-1 rounded-full hover:bg-indigo-200 transition">Full balance {NGN(remaining)}</button>
          </div>
        </div>
      </div>

      {error && <p className="text-rose-500 text-xs font-bold text-center">{error}</p>}

      <Button onClick={pay} loading={loading} disabled={!validAmount} className="w-full" size="lg">
        <HeartHandshake className="w-5 h-5" /> Contribute {NGN(amount || 0)}
      </Button>
      <p className="text-center text-[11px] text-zinc-400">Paid securely via Transactpay. No Asikko account needed.</p>
    </div>
  );
}