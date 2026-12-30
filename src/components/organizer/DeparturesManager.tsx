"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";

export interface ManagedTier {
  name: string;
  price: number;
  capacity: number | null;
  is_closed: boolean;
  sold: number;
}

export interface ManagedDeparture {
  id: string;
  label: string;
  departsAt: string;
  status: "scheduled" | "cancelled";
  cancelReason: string | null;
  tiers: ManagedTier[];
}

export interface PendingRefund {
  id: string;
  ticketRef: string;
  amount: number;
  reason: string | null;
  departure: string;
  requestedAt: string;
}

export interface RouteSettings {
  has_departures: boolean;
  sales_cutoff_minutes: number | null;
  cancellation_policy: "none" | "allowed";
  cancel_until_minutes: number | null;
  route_origin: string;
  route_destination: string;
}

const field =
  "mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-white outline-none focus-visible:border-[#FF3D1F]";
const label = "block text-sm font-bold text-zinc-200";
const card = "rounded-[20px] border border-white/10 bg-[#16181A] p-5 sm:p-6";
const btn =
  "min-h-11 rounded-full bg-[#FF3D1F] px-6 text-xs font-bold text-white disabled:opacity-60";
const ghost =
  "min-h-10 rounded-full border border-white/15 bg-white/5 px-4 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-50";

const naira = (n: number) => `₦${n.toLocaleString()}`;

async function call(url: string, method: "POST" | "PATCH", body: object): Promise<void> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
}

export default function DeparturesManager(p: {
  eventId: string;
  settings: RouteSettings;
  hasTickets: boolean;
  departures: ManagedDeparture[];
  pendingRefunds: PendingRefund[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<RouteSettings>(p.settings);
  const [gen, setGen] = useState({ from: "", to: "", times: "06:00" });
  const [editing, setEditing] = useState<ManagedDeparture | null>(null);
  const [draft, setDraft] = useState<ManagedTier[]>([]);
  const [cancelling, setCancelling] = useState<ManagedDeparture | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState("");

  const run = async (fn: () => Promise<void>, success: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = () =>
    run(async () => {
      await call("/api/organizer/departures", "PATCH", {
        event_id: p.eventId,
        sales_cutoff_minutes: settings.sales_cutoff_minutes,
        cancellation_policy: settings.cancellation_policy,
        cancel_until_minutes: settings.cancellation_policy === "allowed" ? settings.cancel_until_minutes : null,
        route_origin: settings.route_origin,
        route_destination: settings.route_destination,
      });
    }, "Route settings saved");

  const generate = () =>
    run(async () => {
      const times = gen.times.split(",").map((t) => t.trim()).filter(Boolean);
      await call("/api/organizer/departures", "POST", { event_id: p.eventId, from: gen.from, to: gen.to, times });
      setGen({ from: "", to: "", times: gen.times });
    }, "Departures added");

  const openEdit = (d: ManagedDeparture) => {
    setEditing(d);
    setDraft(d.tiers.map((t) => ({ ...t })));
  };

  const saveFares = () => {
    if (!editing) return;
    const tiers = draft.map((t) => ({ name: t.name, price: t.price, capacity: t.capacity, is_closed: t.is_closed }));
    run(async () => {
      await call(`/api/organizer/departures/${editing.id}`, "PATCH", { tiers });
      setEditing(null);
    }, "Fares saved");
  };

  const cancelDeparture = () => {
    if (!cancelling) return;
    run(async () => {
      await call(`/api/organizer/departures/${cancelling.id}/cancel`, "POST", { confirm: true, reason });
      setCancelling(null);
      setConfirmed(false);
      setReason("");
    }, "Departure cancelled and buyers refunded");
  };

  const decide = (id: string, decision: "approve" | "decline") =>
    run(() => call(`/api/organizer/refunds/${id}`, "POST", { decision }), decision === "approve" ? "Refund approved" : "Request declined");

  return (
    <div className="space-y-6">
      {/* 1. Route settings */}
      <section className={`${card} space-y-5`}>
        <div>
          <h2 className="font-heading text-lg font-bold text-white">Route settings</h2>
          <p className="mt-1 text-xs text-[#8D969E]">
            These apply to every departure on this route. Times are in Lagos time (WAT).
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            Starts at
            <input className={field} maxLength={80} value={settings.route_origin} onChange={(e) => setSettings({ ...settings, route_origin: e.target.value })} placeholder="Lagos (Ojota)" />
          </label>
          <label className={label}>
            Ends at
            <input className={field} maxLength={80} value={settings.route_destination} onChange={(e) => setSettings({ ...settings, route_destination: e.target.value })} placeholder="Ibadan" />
          </label>
          <label className={label}>
            Sales close before departure (minutes)
            <input
              type="number"
              min={0}
              max={10080}
              className={field}
              value={settings.sales_cutoff_minutes ?? ""}
              onChange={(e) => setSettings({ ...settings, sales_cutoff_minutes: e.target.value === "" ? null : Number(e.target.value) })}
            />
            <span className="text-xs font-normal text-zinc-500">For example 120 closes sales two hours before each trip.</span>
          </label>
          <label className={label}>
            Can buyers cancel?
            <select className={field} value={settings.cancellation_policy} onChange={(e) => setSettings({ ...settings, cancellation_policy: e.target.value as "none" | "allowed" })}>
              <option value="none">No cancellations</option>
              <option value="allowed">Yes, until a deadline</option>
            </select>
          </label>
          {settings.cancellation_policy === "allowed" && (
            <label className={label}>
              Cancellation deadline (minutes before departure)
              <input
                type="number"
                min={0}
                max={10080}
                className={field}
                value={settings.cancel_until_minutes ?? ""}
                onChange={(e) => setSettings({ ...settings, cancel_until_minutes: e.target.value === "" ? null : Number(e.target.value) })}
              />
              <span className="text-xs font-normal text-zinc-500">Buyers request a cancellation. You approve it before any refund.</span>
            </label>
          )}
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-[#8D969E]">
            {p.hasTickets
              ? "Tickets are already on sale for this route. Changing the cut-off applies to future purchases."
              : "Once tickets are sold, the route's rules can still be changed."}
          </p>
          <button type="button" disabled={busy} onClick={() => void saveSettings()} className={btn}>
            Save settings
          </button>
        </div>
      </section>

      {/* 2. Generate departures */}
      <section className={`${card} space-y-5`}>
        <div>
          <h2 className="font-heading text-lg font-bold text-white">Add departures</h2>
          <p className="mt-1 text-xs text-[#8D969E]">
            Pick a date range and the times the route runs each day. Trips already added are kept, and past times are skipped.
          </p>
        </div>
        {!p.settings.has_departures && !settings.has_departures ? (
          <p className="rounded-xl border border-dashed border-white/15 p-4 text-sm text-zinc-400">Save the route settings first.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <label className={label}>
              From
              <input type="date" className={field} value={gen.from} onChange={(e) => setGen({ ...gen, from: e.target.value })} />
            </label>
            <label className={label}>
              To
              <input type="date" className={field} value={gen.to} onChange={(e) => setGen({ ...gen, to: e.target.value })} />
            </label>
            <label className={label}>
              Departure times
              <input className={field} value={gen.times} onChange={(e) => setGen({ ...gen, times: e.target.value })} placeholder="06:00, 14:00" />
              <span className="text-xs font-normal text-zinc-500">24-hour format, separated by commas.</span>
            </label>
            <div className="sm:col-span-3 flex justify-end">
              <button type="button" disabled={busy || !gen.from || !gen.to || !gen.times} onClick={() => void generate()} className={btn}>
                Add departures
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 3. Refund requests */}
      {p.pendingRefunds.length > 0 && (
        <section className={`${card} space-y-4`}>
          <div>
            <h2 className="font-heading text-lg font-bold text-white">Cancellation requests</h2>
            <p className="mt-1 text-xs text-[#8D969E]">Approve a request to mark the ticket refunded. Nothing is paid out automatically.</p>
          </div>
          <ul className="divide-y divide-white/10">
            {p.pendingRefunds.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-white">{r.ticketRef}</p>
                  <p className="text-xs text-[#8D969E]">{r.departure} · {naira(r.amount)}</p>
                  {r.reason && <p className="mt-1 text-xs text-zinc-400">“{r.reason}”</p>}
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => void decide(r.id, "decline")} className={ghost}>Decline</button>
                  <button type="button" disabled={busy} onClick={() => void decide(r.id, "approve")} className={btn}>Approve</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 4. Departures list */}
      <section className={`${card} space-y-4`}>
        <h2 className="font-heading text-lg font-bold text-white">Scheduled departures</h2>
        {p.departures.length === 0 ? (
          <p className="text-sm text-zinc-400">No departures yet.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {p.departures.map((d) => {
              const cancelled = d.status === "cancelled";
              const sold = d.tiers.reduce((n, t) => n + t.sold, 0);
              return (
                <li key={d.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-bold text-white">
                      {d.label}{" "}
                      {cancelled ? (
                        <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase text-zinc-400">Cancelled</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-[#8D969E]">
                      {sold} sold · {d.tiers.map((t) => `${t.name} ${naira(t.price)}`).join(" · ") || "No fares"}
                    </p>
                    {cancelled && d.cancelReason && <p className="mt-1 text-xs text-zinc-500">{d.cancelReason}</p>}
                  </div>
                  {!cancelled && (
                    <div className="flex gap-2">
                      <button type="button" disabled={busy} onClick={() => openEdit(d)} className={ghost}>Fares and seats</button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setCancelling(d);
                          setConfirmed(false);
                          setReason("");
                        }}
                        className="min-h-10 rounded-full border border-[#FF3D1F]/40 px-4 text-xs font-bold text-[#FF3D1F] hover:bg-[#FF3D1F]/10 disabled:opacity-50"
                      >
                        Cancel departure
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Fares and seats */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing ? `Fares: ${editing.label}` : "Fares"}>
        <div className="space-y-4">
          {draft.map((t, i) => (
            <div key={t.name} className="rounded-xl border border-zinc-200 p-4 dark:border-white/10">
              <p className="font-bold text-zinc-900 dark:text-white">{t.name}</p>
              <p className="text-xs text-zinc-500">{t.sold} sold</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-200">
                  Fare (₦)
                  <input
                    type="number"
                    min={0}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-white/15 dark:bg-white/5 dark:text-white"
                    value={t.price}
                    onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)))}
                  />
                </label>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-200">
                  Seats (blank = no limit)
                  <input
                    type="number"
                    min={1}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-white/15 dark:bg-white/5 dark:text-white"
                    value={t.capacity ?? ""}
                    onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, capacity: e.target.value === "" ? null : Number(e.target.value) } : x)))}
                  />
                </label>
                <label className="flex items-end gap-2 pb-2 text-xs font-bold text-zinc-700 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={t.is_closed}
                    onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, is_closed: e.target.checked } : x)))}
                  />
                  Stop selling this fare
                </label>
              </div>
            </div>
          ))}
          <button type="button" disabled={busy} onClick={() => void saveFares()} className="min-h-11 w-full rounded-xl bg-[#FF3D1F] font-bold text-white disabled:opacity-60">
            Save fares
          </button>
        </div>
      </Modal>

      {/* Cancel departure: explicit confirmation before any refund runs */}
      <Modal open={Boolean(cancelling)} onClose={() => setCancelling(null)} title="Cancel this departure?">
        {cancelling && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              <strong>{cancelling.label}</strong> will be cancelled. Every active ticket on it will be refunded and buyers will be emailed. This can&apos;t be undone.
            </p>
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              {cancelling.tiers.reduce((n, t) => n + t.sold, 0)} tickets will be affected.
            </p>
            <label className="block text-sm font-bold text-zinc-800 dark:text-zinc-200">
              Reason (shown to buyers)
              <input
                maxLength={200}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Vehicle breakdown"
                className="mt-1 w-full rounded-xl border border-zinc-300 px-4 py-3 dark:border-white/15 dark:bg-white/5 dark:text-white"
              />
            </label>
            <label className="flex items-start gap-2 text-sm text-zinc-800 dark:text-zinc-200">
              <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              I understand the tickets will be refunded and this can&apos;t be undone.
            </label>
            <button
              type="button"
              disabled={busy || !confirmed}
              onClick={() => void cancelDeparture()}
              className="min-h-11 w-full rounded-xl bg-[#FF3D1F] font-bold text-white disabled:opacity-50"
            >
              Cancel departure and refund buyers
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
