"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Minus, Plus } from "lucide-react";
import { buyerFees, splitFees } from "@/lib/fees";
import { useOrderStatus } from "./useOrderStatus";

export interface TicketFormTier {
  name: string;
  description: string | null;
  price: number;
  /** Price before fees; coupons are worked out on this. */
  base?: number;
  soldOut: boolean;
}
export interface TicketFormField {
  key: string;
  label: string;
  type: "text" | "tel" | "email" | "select" | "number";
  required: boolean;
  options?: string[];
}
/** A route departure the buyer can pick. Null closedMessage means it can be bought. */
export interface TicketFormDeparture {
  id: string;
  departsAt: string;
  label: string;
  closedMessage: string | null;
  tiers: TicketFormTier[];
}
export interface TicketFormProps {
  eventId: string;
  tiers: TicketFormTier[];
  /** Route events: pick a departure first, then a fare on it. */
  departures?: TicketFormDeparture[] | null;
  /** Asikko's commission, and whether the organizer covers every fee. */
  feePercent: number;
  absorbFees: boolean;
  fields: TicketFormField[];
  orderMin: number;
  orderMax: number;
  /** Set when tickets can't be bought right now; shown instead of the form. */
  closedMessage: string | null;
  embedId?: string;
  /** Absolute site origin, because event websites run on their own subdomain. */
  siteUrl: string;
  /** Previews only: the form works but never sends anything. */
  demo?: boolean;
}

const inputClass =
  "mt-1 w-full min-h-12 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-base text-zinc-900 outline-none focus-visible:border-zinc-900 focus-visible:ring-2 focus-visible:ring-[var(--form-accent,#FF3D1F)]";
const HOLD_MS = 15 * 60_000;
/** Sent by the departure board on route websites when a visitor picks a trip. */
export const PICK_DEPARTURE = "asikko:pick-departure";

/** Compact guest checkout used by website embeds and event websites. */
export default function TicketForm(p: TicketFormProps) {
  const firstOpenDeparture = p.departures?.find((d) => !d.closedMessage) ?? p.departures?.[0] ?? null;
  const [departureId, setDepartureId] = useState<string | null>(() => firstOpenDeparture?.id ?? null);
  const departure = p.departures ? (p.departures.find((d) => d.id === departureId) ?? null) : null;
  const tiers = p.departures ? (departure?.tiers ?? []) : p.tiers;
  const [tier, setTier] = useState<string | null>(() => {
    const start = p.departures ? (firstOpenDeparture?.tiers ?? []) : p.tiers;
    return start.find((t) => !t.soldOut)?.name ?? null;
  });
  const [quantity, setQuantity] = useState(p.orderMin);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One id per attempt: retrying after a dropped connection returns the same order.
  const [requestId, setRequestId] = useState<string | null>(null);
  const [order, setOrder] = useState<{ reference: string; amount: number; at: number } | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; type: string; value: number } | null>(null);
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const status = useOrderStatus(order?.reference ?? null, Boolean(order));

  useEffect(() => {
    if (!order) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [order]);

  const departures = p.departures;
  useEffect(() => {
    const pick = (e: Event) => {
      const next = departures?.find((d) => d.id === (e as CustomEvent<string>).detail && !d.closedMessage);
      if (!next) return;
      setDepartureId(next.id);
      setTier(next.tiers.find((t) => !t.soldOut)?.name ?? null);
      setRequestId(null);
      setError(null);
    };
    window.addEventListener(PICK_DEPARTURE, pick);
    return () => window.removeEventListener(PICK_DEPARTURE, pick);
  }, [departures]);

  if (p.closedMessage) return <Notice title={p.closedMessage} />;
  if (p.departures && p.departures.length === 0) return <Notice title="No departures on sale right now" />;
  if (!tier) return <Notice title="Sold out" />;
  if (done || status === "paid") {
    return (
      <Notice
        success
        title={done === "pending" ? "Request received" : done === "waitlist" ? "You're on the waitlist" : "You're registered"}
        text={
          done === "pending"
            ? "The organizer will review it and you'll hear back by email."
            : done === "waitlist"
              ? "We'll email you if a place opens up."
              : `Your ticket is on its way to ${email}.`
        }
      />
    );
  }

  const change = (fn: () => void) => {
    fn();
    setRequestId(null);
    setError(null);
  };
  const setAnswer = (i: number, key: string, value: string) =>
    change(() =>
      setAnswers((prev) => {
        const next = [...prev];
        next[i] = { ...next[i], [key]: value };
        return next;
      }),
    );

  if (order) {
    const left = Math.max(0, Math.floor((order.at + HOLD_MS - (now || order.at)) / 1000));
    const href = `${p.siteUrl}/pay/${order.reference}`;
    return (
      <div className="text-center" aria-live="polite">
        <h2 className="text-xl font-extrabold">Pay to get your ticket</h2>
        <p className="mt-1 text-3xl font-extrabold">₦{order.amount.toLocaleString()}</p>
        {left > 0 ? (
          <>
            <p className="mt-2 text-sm text-zinc-600">
              Held for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </p>
            <a
              href={href}
              target="_blank"
              rel="noopener"
              className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--form-accent,#FF3D1F)] font-bold text-[var(--form-on-accent,#fff)]"
            >
              Pay now <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
            <a href={href} target="_top" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-zinc-700 underline">
              Pay in this window instead
            </a>
            <p className="mt-2 text-xs text-zinc-500">This page updates by itself once you&apos;ve paid.</p>
          </>
        ) : (
          <p className="mt-4 text-sm font-semibold text-amber-800">Your hold ran out. If you&apos;ve already paid, check your email.</p>
        )}
        <button
          type="button"
          onClick={() => {
            setOrder(null);
            setRequestId(null);
          }}
          className="mt-3 min-h-11 text-sm font-semibold text-zinc-600 underline"
        >
          Start again
        </button>
      </div>
    );
  }

  const selected = tiers.find((t) => t.name === tier)!;

  const base = selected.base ?? selected.price;
  const subtotal = base * quantity;
  const discount = coupon
    ? Math.min(subtotal, coupon.type === "percentage" ? (subtotal * coupon.value) / 100 : coupon.value)
    : 0;
  const isFree = selected.price <= 0 || discount >= subtotal;
  // The server prices the order again; this is what the buyer should expect to see.
  const total = isFree ? 0 : splitFees(subtotal - discount, p.feePercent, p.absorbFees).total;
  const fees = isFree ? 0 : buyerFees(subtotal - discount, p.feePercent, p.absorbFees);

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponError(null);
    if (p.demo) return setCouponError("Coupons don't work in this preview.");
    setBusy(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode, event_id: p.eventId, subtotal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      change(() => setCoupon({ code: data.coupon.code, type: data.coupon.discount_type, value: data.coupon.discount_value }));
    } catch (err) {
      setCouponError((err as Error).message || "Couldn't check that code. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (p.demo) return setError("This is a preview, so nothing was sent.");
    if (p.departures && !departure) return setError("Choose a departure to continue.");
    setBusy(true);
    setError(null);
    const id = requestId ?? crypto.randomUUID();
    setRequestId(id);
    const body = JSON.stringify({
      event_id: p.eventId,
      ticket_type_name: tier,
      quantity,
      email,
      guest_name: name,
      request_id: id,
      embed_id: p.embedId,
      departure_id: departure?.id,
      coupon_code: coupon?.code,
      assignments: Array.from({ length: quantity }, (_, i) => ({ self: true, registration: answers[i] ?? {} })),
    });
    const post = (path: string) =>
      fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body });
    try {
      const res = await post(isFree ? "/api/checkout/free" : "/api/checkout/initialize");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      if (!isFree) {
        setOrder({ reference: data.reference, amount: data.amount, at: Date.now() });
      } else {
        setDone(data.registration_status ?? "approved");
      }
    } catch (err) {
      setError(
        err instanceof TypeError ? "Connection problem. Try again: you won't be registered or charged twice." : (err as Error).message,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5 text-left">
      {p.departures && (
        <fieldset>
          <legend className="text-sm font-bold">Choose a departure</legend>
          <div className="mt-2 space-y-2">
            {p.departures.map((d) => (
              <label
                key={d.id}
                className={`flex min-h-14 items-center gap-3 rounded-xl border p-3 ${
                  d.closedMessage ? "opacity-50" : "cursor-pointer"
                } ${departureId === d.id ? "border-[var(--form-accent,#FF3D1F)] bg-[color-mix(in_srgb,var(--form-accent,#FF3D1F)_7%,white)]" : "border-zinc-300 bg-white"}`}
              >
                <input
                  type="radio"
                  name="departure"
                  checked={departureId === d.id}
                  disabled={Boolean(d.closedMessage)}
                  onChange={() =>
                    change(() => {
                      setDepartureId(d.id);
                      setTier(d.tiers.find((t) => !t.soldOut)?.name ?? null);
                    })
                  }
                  className="h-5 w-5 accent-[var(--form-accent,#FF3D1F)]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{d.label}</span>
                  {d.closedMessage && <span className="block text-xs text-zinc-600">{d.closedMessage}</span>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="text-sm font-bold">Choose a ticket</legend>
        <div className="mt-2 space-y-2">
          {tiers.map((t) => (
            <label
              key={t.name}
              className={`flex min-h-14 items-center gap-3 rounded-xl border p-3 ${
                t.soldOut ? "opacity-50" : "cursor-pointer"
              } ${tier === t.name ? "border-[var(--form-accent,#FF3D1F)] bg-[color-mix(in_srgb,var(--form-accent,#FF3D1F)_7%,white)]" : "border-zinc-300 bg-white"}`}
            >
              <input
                type="radio"
                name="tier"
                checked={tier === t.name}
                disabled={t.soldOut}
                onChange={() => change(() => setTier(t.name))}
                className="h-5 w-5 accent-[var(--form-accent,#FF3D1F)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{t.name}</span>
                {t.description && <span className="block text-xs text-zinc-600">{t.description}</span>}
              </span>
              <span className="shrink-0 text-right font-bold">
                {t.soldOut ? "Sold out" : t.price > 0 ? `₦${(t.base ?? t.price).toLocaleString()}` : "Free"}
                {!t.soldOut && t.base !== undefined && t.price > t.base && (
                  <span className="block text-xs font-normal text-zinc-600">+ ₦{(t.price - t.base).toLocaleString()} fees</span>
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {p.orderMax > p.orderMin && (
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold">How many?</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Fewer tickets"
              disabled={quantity <= p.orderMin}
              onClick={() => change(() => setQuantity(quantity - 1))}
              className="grid h-11 w-11 place-items-center rounded-xl border border-zinc-300 bg-white disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <output className="w-6 text-center font-bold">{quantity}</output>
            <button
              type="button"
              aria-label="More tickets"
              disabled={quantity >= p.orderMax}
              onClick={() => change(() => setQuantity(quantity + 1))}
              className="grid h-11 w-11 place-items-center rounded-xl border border-zinc-300 bg-white disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <label className="block text-sm font-bold">
        Full name
        <input required autoComplete="name" value={name} onChange={(e) => change(() => setName(e.target.value))} className={inputClass} />
      </label>
      <label className="block text-sm font-bold">
        Email
        <input
          required
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => change(() => setEmail(e.target.value.trim()))}
          className={inputClass}
        />
        <span className="mt-1 block text-xs font-normal text-zinc-500">Your ticket is sent here.</span>
      </label>

      {p.fields.length > 0 &&
        Array.from({ length: quantity }, (_, i) => (
          <fieldset key={i} className="space-y-3 rounded-xl border border-zinc-200 p-3">
            <legend className="px-1 text-xs font-bold text-zinc-600">{quantity > 1 ? `Ticket ${i + 1}` : "A few questions"}</legend>
            {p.fields.map((f) => (
              <label key={f.key} className="block text-sm font-bold">
                {f.label}
                {f.required && <span className="text-[#E02C10]"> *</span>}
                {f.type === "select" ? (
                  <select
                    required={f.required}
                    value={answers[i]?.[f.key] ?? ""}
                    onChange={(e) => setAnswer(i, f.key, e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Choose</option>
                    {f.options?.map((o) => <option key={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    type={f.type}
                    required={f.required}
                    value={answers[i]?.[f.key] ?? ""}
                    onChange={(e) => setAnswer(i, f.key, e.target.value)}
                    className={inputClass}
                  />
                )}
              </label>
            ))}
          </fieldset>
        ))}

      {selected.price > 0 && (
        <div>
          {coupon ? (
            <p className="flex min-h-11 items-center justify-between text-sm">
              <span><strong>{coupon.code}</strong> applied</span>
              <button type="button" onClick={() => change(() => { setCoupon(null); setCouponCode(""); })} className="min-h-11 px-2 font-semibold underline">Remove</button>
            </p>
          ) : couponOpen ? (
            <>
              <label className="block text-sm font-bold">
                Coupon code
                <span className="flex gap-2">
                  <input
                    value={couponCode}
                    autoCapitalize="characters"
                    onChange={(e) => { setCouponCode(e.target.value); setCouponError(null); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyCoupon(); } }}
                    className={`${inputClass} min-w-0 uppercase`}
                  />
                  <button type="button" disabled={busy} onClick={() => void applyCoupon()} className="mt-1 min-h-12 shrink-0 rounded-xl border border-zinc-300 bg-white px-5 font-bold">Apply</button>
                </span>
              </label>
              {couponError && <p role="alert" className="mt-1 text-sm font-semibold text-[#C2250C]">{couponError}</p>}
            </>
          ) : (
            <button type="button" onClick={() => setCouponOpen(true)} className="min-h-11 text-sm font-semibold underline">Have a coupon?</button>
          )}
          {fees > 0 && (
            <p className="mt-2 flex items-baseline justify-between border-t border-zinc-200 pt-3 text-sm text-zinc-600">
              <span>Platform and payment fees</span>
              <span>₦{fees.toLocaleString()}</span>
            </p>
          )}
          <p className={`flex items-baseline justify-between font-bold ${fees > 0 ? "mt-1" : "mt-2 border-t border-zinc-200 pt-3"}`}>
            <span>Total</span>
            <span className="text-xl">{isFree ? "Free" : `₦${total.toLocaleString()}`}</span>
          </p>
        </div>
      )}

      {error && <p role="alert" className="text-sm font-semibold text-[#E02C10]">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--form-accent,#FF3D1F)] font-bold text-[var(--form-on-accent,#fff)] disabled:opacity-60"
      >
        {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
        {isFree ? "Register" : "Continue to payment"}
      </button>
    </form>
  );
}

function Notice({ title, text, success }: { title: string; text?: string; success?: boolean }) {
  return (
    <div className="py-8 text-center" role="status">
      {success && <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-[#3D6B4A]" aria-hidden />}
      <h2 className="text-xl font-extrabold">{title}</h2>
      {text && <p className="mt-2 text-sm text-zinc-600">{text}</p>}
    </div>
  );
}
