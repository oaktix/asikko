"use client";

/**
 * Asikko FlexPay payment panel. Used for BOTH the first (reservation) payment
 * at checkout and the "continue payment" flow in the dashboard. It collects the
 * amount to pay now, validates the 30% minimum on first payment, optionally
 * gates on Terms acceptance, then opens the Transactpay SDK using a reference
 * minted by /api/checkout/flexpay/initialize.
 */
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import Progress from "@/components/ui/Progress";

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

function useCountdown(deadline?: string): string {
  const [label, setLabel] = useState("");
  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      const ms = new Date(deadline).getTime() - Date.now();
      if (ms <= 0) {
        setLabel("Event started");
        return;
      }
      const d = Math.floor(ms / 86_400_000);
      const h = Math.floor((ms % 86_400_000) / 3_600_000);
      const m = Math.floor((ms % 3_600_000) / 60_000);
      setLabel(d > 0 ? `${d}d ${h}h left` : h > 0 ? `${h}h ${m}m left` : `${m}m left`);
    };
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [deadline]);
  return label;
}

export interface FlexPayPanelProps {
  total: number;
  alreadyPaid: number;
  /** Minimum acceptable payment now (30% of total on first payment, else a tiny epsilon). */
  minNow: number;
  deadline?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  description: string;
  eventTitle: string;
  /** Require the Terms checkbox before paying (first payment only). */
  termsRequired?: boolean;
  /** Build the POST body for /api/checkout/flexpay/initialize given the chosen amount. */
  buildInitBody: (amount: number, termsAccepted: boolean) => Record<string, unknown>;
  onSuccess: (reference: string) => void;
}

export default function FlexPayPanel(props: FlexPayPanelProps) {
  const { total, alreadyPaid, minNow, deadline, termsRequired } = props;
  const remaining = useMemo(() => Math.max(0, Math.round((total - alreadyPaid) * 100) / 100), [total, alreadyPaid]);
  // First payment defaults to the 30% minimum; a continue payment defaults to the full remaining.
  const defaultNow = useMemo(
    () => (alreadyPaid > 0 ? remaining : Math.min(remaining, Math.max(minNow, 0))),
    [remaining, minNow, alreadyPaid],
  );

  const [amount, setAmount] = useState<number>(defaultNow);
  const [terms, setTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const countdown = useCountdown(deadline);

  useEffect(() => setAmount(defaultNow), [defaultNow]);

  const paidPct = total > 0 ? (alreadyPaid / total) * 100 : 0;
  const previewPct = total > 0 ? Math.min(100, ((alreadyPaid + (amount || 0)) / total) * 100) : 0;
  const newRemaining = Math.max(0, Math.round((remaining - (amount || 0)) * 100) / 100);

  const amountValid = amount >= minNow - 0.01 && amount <= remaining + 0.01 && amount > 0;
  const canPay = amountValid && (!termsRequired || terms) && !loading;

  const handlePay = async () => {
    setError(null);
    if (!amountValid) {
      setError(`Enter between ${NGN(minNow)} and ${NGN(remaining)}.`);
      return;
    }
    if (termsRequired && !terms) {
      setError("Please accept the FlexPay Terms to continue.");
      return;
    }
    setLoading(true);
    try {
      const ok = await loadTransactpayScript();
      if (!ok) throw new Error("Couldn't load the secure payment window. Please retry.");

      const res = await fetch("/api/checkout/flexpay/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(props.buildInitBody(Math.round(amount * 100) / 100, terms)),
      });
      const data = await res.json();
      // Race condition: FlexPay allocation for this tier was exhausted between
      // page load and checkout. Surface the friendly message and nudge the buyer
      // back to full payment — never crash. No slot counts are exposed.
      if (res.status === 409 && data?.error === "flexpay_unavailable") {
        setError(data.message || "FlexPay is no longer available for this ticket type. Please continue with full payment.");
        return;
      }
      if (!res.ok) throw new Error(data.error || "Could not start FlexPay payment.");

      const reference: string = data.reference;
      const confirmedAmount: number = data.amount;

      const fullName = [props.firstName, props.lastName].filter(Boolean).join(" ") || "ASIKKO Buyer";
      const parts = fullName.trim().split(/\s+/);

      const w = window as unknown as {
        CheckoutNS: {
          PaymentCheckout: new (o: Record<string, unknown>) => { init: () => void };
        };
      };
      const checkout = new w.CheckoutNS.PaymentCheckout({
        firstName: parts[0] || "ASIKKO",
        lastName: parts.slice(1).join(" ") || "Buyer",
        mobile: props.phone || "09000000000",
        country: "NG",
        email: props.email,
        currency: "NGN",
        amount: confirmedAmount,
        reference,
        merchantReference: reference,
        description: props.description,
        apiKey: process.env.NEXT_PUBLIC_TRANSACTPAY_PUBLIC_KEY || "",
        encryptionKey: process.env.NEXT_PUBLIC_TRANSACTPAY_ENCRYPTION_KEY || "",
        onCompleted: (d: { status?: string }) => {
          if (d?.status?.toLowerCase() === "successful") props.onSuccess(reference);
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

  return (
    <div className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50 p-4">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700">
          🟠 Asikko FlexPay
        </span>
        {countdown && <span className="text-xs font-semibold text-zinc-500">{countdown}</span>}
      </div>

      {/* Summary */}
      <div className="space-y-1.5 text-sm">
        <div className="flex justify-between gap-3"><span className="text-zinc-500">Total</span><span className="font-semibold text-zinc-800 shrink-0 whitespace-nowrap">{NGN(total)}</span></div>
        {alreadyPaid > 0 && (
          <div className="flex justify-between gap-3"><span className="text-zinc-500">Paid so far</span><span className="font-semibold text-zinc-800 shrink-0 whitespace-nowrap">{NGN(alreadyPaid)}</span></div>
        )}
        <div className="flex justify-between gap-3"><span className="text-zinc-500 min-w-0">Minimum {alreadyPaid > 0 ? "payment" : "first payment (30%)"}</span><span className="font-semibold text-zinc-800 shrink-0 whitespace-nowrap">{NGN(minNow)}</span></div>
        <div className="flex justify-between gap-3"><span className="text-zinc-500">Remaining</span><span className="font-semibold text-zinc-800 shrink-0 whitespace-nowrap">{NGN(remaining)}</span></div>
      </div>

      {/* Amount input */}
      <div className="space-y-1">
        <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Amount paying now</label>
        <div className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 font-bold">₦</span>
          <input
            type="number"
            inputMode="decimal"
            min={minNow}
            max={remaining}
            value={Number.isFinite(amount) ? amount : ""}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full bg-white border border-zinc-200 rounded-xl pl-8 pr-4 py-3 focus:outline-none focus:border-orange-500 text-zinc-800 font-bold"
          />
        </div>
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={() => setAmount(minNow)} className="text-[11px] font-bold text-orange-700 bg-orange-100 px-2.5 py-1 rounded-full hover:bg-orange-200 transition">Min {NGN(minNow)}</button>
          <button type="button" onClick={() => setAmount(remaining)} className="text-[11px] font-bold text-orange-700 bg-orange-100 px-2.5 py-1 rounded-full hover:bg-orange-200 transition">Pay full {NGN(remaining)}</button>
        </div>
      </div>

      {/* Progress preview */}
      <div className="space-y-1.5">
        <Progress value={previewPct} />
        <div className="flex justify-between text-[11px] font-semibold">
          <span className="text-orange-700">{Math.round(previewPct)}% after this payment</span>
          <span className="text-zinc-500">Balance left: {NGN(newRemaining)}</span>
        </div>
        {alreadyPaid > 0 && <p className="text-[11px] text-zinc-400">Currently {Math.round(paidPct)}% paid</p>}
      </div>

      {/* Reservation notice — shown before the first (reservation) payment */}
      {termsRequired && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-relaxed">
          <p className="font-bold mb-1">🎟️ Reservation notice</p>
          Your first payment secures your ticket reservation and is <strong>non-refundable</strong>. If you later qualify
          for a refund, only eligible installments paid after this deposit may be refunded, less processing fees.
        </div>
      )}

      {/* Terms */}
      {termsRequired && (
        <label className="flex items-start gap-2 text-xs text-zinc-600 cursor-pointer">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 accent-orange-600" />
          <span>
            I accept the{" "}
            <Link href="/flexpay/terms" target="_blank" className="text-orange-700 font-bold underline">
              FlexPay Terms &amp; Conditions
            </Link>
            , and I understand my reservation deposit is non-refundable. My ticket is reserved now and issued once fully
            paid before the event starts.
          </span>
        </label>
      )}

      {error && <p className="text-rose-500 text-xs font-bold text-center">{error}</p>}

      <button
        onClick={handlePay}
        disabled={!canPay}
        className="w-full py-3.5 rounded-xl bg-gradient-to-r from-orange-500 to-[#FF3D1F] text-white font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-orange-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Initializing…</> : `Reserve & Pay ${NGN(amount || 0)}`}
      </button>
      <p className="text-center text-[11px] text-zinc-400">Reserve now. Pay your way — any amount, anytime before the event.</p>
    </div>
  );
}
