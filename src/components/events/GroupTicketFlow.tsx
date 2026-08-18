"use client";

import { useEffect, useMemo, useState } from "react";
import { X, Users, Copy, Check, Link2, Trash2 } from "lucide-react";
import Button from "@/components/ui/Button";
import { toast } from "sonner";

const NGN = (n: number) => `₦${Number(n || 0).toLocaleString()}`;

interface GroupModalProps {
  event: {
    id: string;
    title: string;
    absorb_fees?: boolean;
    order_max?: number | null;
  };
  ticketType: {
    name: string;
    price: number;
    early_bird_price?: number | null;
    early_bird_capacity?: number | null;
    early_bird_until?: string;
    sold_count?: number;
  };
  onClose: () => void;
}

interface MemberRow {
  email: string;
  name: string;
  share: number;
}

export default function GroupTicketFlow({ event, ticketType, onClose }: GroupModalProps) {
  const [quantity, setQuantity] = useState(2);
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");
  const [members, setMembers] = useState<MemberRow[]>([{ email: "", name: "", share: 0 }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const orderMax = Math.min(20, Number(event.order_max) > 0 ? Number(event.order_max) : 10);

  useEffect(() => {
    setMembers((prev) => {
      const next = [...prev];
      while (next.length < quantity) next.push({ email: "", name: "", share: 0 });
      return next.slice(0, quantity);
    });
  }, [quantity]);

  // Effective per-ticket price (early-bird aware) + platform fee, mirroring the API.
  const effectivePrice = useMemo(() => {
    let p = Number(ticketType.price);
    const now = new Date();
    const hasEarly = ticketType.early_bird_price !== undefined && ticketType.early_bird_price !== null;
    const notExpired = ticketType.early_bird_until ? new Date(ticketType.early_bird_until) > now : true;
    const hasCapacity = ticketType.early_bird_capacity
      ? (ticketType.sold_count ?? 0) < Number(ticketType.early_bird_capacity)
      : true;
    if (hasEarly && notExpired && hasCapacity) p = Number(ticketType.early_bird_price);
    return p;
  }, [ticketType]);

  const total = useMemo(() => {
    const subtotal = effectivePrice * quantity;
    const F = event.absorb_fees ? 0 : 0.04;
    return Math.round(subtotal * (1 + F) * 100) / 100;
  }, [effectivePrice, quantity, event.absorb_fees]);

  const share = useMemo(() => Math.round((total / quantity) * 100) / 100, [total, quantity]);

  const validEmails = members.every((m) => m.email.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email.trim()));
  const customSum = members.reduce((s, m) => s + Number(m.share || 0), 0);
  const customOk = splitMode === "custom" ? Math.abs(customSum - total) <= 0.05 : true;
  const canCreate = quantity >= 2 && quantity <= orderMax && validEmails && customOk && !busy;

  const setMember = (i: number, patch: Partial<MemberRow>) =>
    setMembers((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/group-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_id: event.id,
          ticket_type: ticketType.name,
          quantity,
          split_mode: splitMode,
          members: members.map((m) => ({
            email: m.email.trim(),
            name: m.name.trim() || undefined,
            share_amount: splitMode === "custom" ? Number(m.share) : undefined,
          })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn't create the group");
      setCreatedUrl(json.group.status_url);
      toast.success("Group created! Invites sent.", {
        description: "Each member got an email with the group link.",
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* noop */
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto relative z-10 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl p-6 sm:p-7 text-zinc-800 dark:text-zinc-100">
        <button aria-label="Close" onClick={onClose} className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-600">
          <X className="w-6 h-6" />
        </button>

        {createdUrl ? (
          <div className="space-y-5 text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <Users className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-white">Group created! 🎉</h2>
              <p className="text-sm text-zinc-500 mt-1">
                Invites sent to all {quantity} members. Share the link below to make sure nobody misses it.
              </p>
            </div>
            <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-900 rounded-xl p-2.5">
              <input
                readOnly
                value={createdUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 min-w-0 bg-transparent text-[11px] text-zinc-600 dark:text-zinc-300 focus:outline-none"
              />
              <button onClick={copy} className="shrink-0 flex items-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700">
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <Button onClick={onClose} variant="outline" className="w-full">Done</Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <p className="text-xs text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-widest mb-1">Buy as a group</p>
              <h2 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">{event.title}</h2>
              <p className="text-sm text-zinc-500 mt-1">
                {quantity} × {ticketType.name} · {NGN(total)} total
                {!event.absorb_fees && " · fees included"}
              </p>
            </div>

            {/* Quantity */}
            <div>
              <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Number of tickets</label>
              <div className="flex flex-wrap items-center gap-2 mt-1.5">
                {[2, 3, 4, 5, 6].concat(quantity > 6 && quantity <= orderMax ? [quantity] : []).filter((n, i, a) => a.indexOf(n) === i && n <= orderMax).map((n) => (
                  <button
                    key={n}
                    onClick={() => setQuantity(n)}
                    className={`w-10 h-10 rounded-xl text-sm font-bold transition ${
                      quantity === n ? "bg-indigo-600 text-white" : "bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-zinc-400 mt-1">Each ticket is one group member. Max {orderMax} per group.</p>
            </div>

            {/* Split mode */}
            <div>
              <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">How to split</label>
              <div className="grid grid-cols-2 gap-2 mt-1.5">
                {(["equal", "custom"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setSplitMode(m)}
                    className={`py-2.5 rounded-xl text-sm font-bold border transition ${
                      splitMode === m
                        ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                        : "border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:border-zinc-300"
                    }`}
                  >
                    {m === "equal" ? "Split evenly" : "Custom amounts"}
                  </button>
                ))}
              </div>
            </div>

            {/* Members */}
            <div className="space-y-2.5">
              <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Members (1 per ticket)</label>
              {members.map((m, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <input
                    value={m.email}
                    onChange={(e) => setMember(i, { email: e.target.value })}
                    type="email"
                    placeholder="member@email.com"
                    className="flex-1 min-w-0 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 text-zinc-800 dark:text-zinc-100"
                  />
                  <input
                    value={m.name}
                    onChange={(e) => setMember(i, { name: e.target.value })}
                    placeholder="Name (optional)"
                    className="w-32 hidden sm:block bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 text-zinc-800 dark:text-zinc-100"
                  />
                  {splitMode === "custom" && (
                    <div className="relative shrink-0">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-zinc-500">₦</span>
                      <input
                        value={m.share || ""}
                        onChange={(e) => setMember(i, { share: Number(e.target.value) })}
                        type="number"
                        inputMode="decimal"
                        placeholder="0"
                        className="w-24 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-6 pr-2 py-2 text-sm focus:outline-none focus:border-indigo-500 text-zinc-800 dark:text-zinc-100"
                      />
                    </div>
                  )}
                  {members.length > 1 && (
                    <button
                      onClick={() => {
                        setMembers((prev) => prev.filter((_, idx) => idx !== i));
                        setQuantity((q) => Math.max(2, q - 1));
                      }}
                      className="text-zinc-400 hover:text-rose-500"
                      aria-label="Remove member"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              {splitMode === "equal" && (
                <p className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                  <Link2 className="w-3 h-3" /> Each member pays {NGN(share)} (1 ticket each).
                </p>
              )}
              {splitMode === "custom" && (
                <p className={`text-[11px] font-bold ${customOk ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
                  Total: {NGN(customSum)} of {NGN(total)}
                </p>
              )}
            </div>

            {error && <p className="text-rose-500 text-xs font-bold text-center">{error}</p>}

            <Button onClick={submit} loading={busy} disabled={!canCreate} className="w-full" size="lg">
              <Users className="w-5 h-5" /> Create group & send invites
            </Button>
            <p className="text-[11px] text-zinc-400 text-center">
              Each member pays their own share via a secure link. The group completes when everyone pays.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}