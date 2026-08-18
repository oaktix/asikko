"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, Download, Loader2 } from "lucide-react";
import { PLAN_STATUS_LABEL, type PlanStatus, type RefundStatus } from "@/lib/flexpay/constants";
import { computeRefundBreakdown } from "@/lib/flexpay/refund";

const NGN = (n: number) => `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export interface AdminPlanRow {
  id: string;
  status: PlanStatus;
  eventTitle: string;
  buyer: string;
  paid: number;
  total: number;
  remaining: number;
  deadline: string;
}

export interface AdminAllocationRow {
  eventId: string;
  eventTitle: string;
  ticketTypeName: string;
  allocation: number | null; // null = unlimited
  used: number;
  active: number;
  completed: number;
  cancelled: number;
}

export interface AdminRefundRow {
  id: string;
  eventTitle: string;
  buyer: string;
  status: RefundStatus;
  amountRequested: number;
  reservationDeposit: number | null;
  processingFee: number;
  amountApproved: number | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
  refundReference: string | null;
  adminNotes: string | null;
  createdAt: string;
}

export default function AdminFlexPayConsole({
  plans,
  refunds,
  allocationRows,
  query,
  totalPlans,
  shown,
}: {
  plans: AdminPlanRow[];
  refunds: AdminRefundRow[];
  allocationRows: AdminAllocationRow[];
  query: string;
  totalPlans: number;
  shown: number;
}) {
  const router = useRouter();
  const [q, setQ] = useState(query);
  const [allocQuery, setAllocQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [refundForm, setRefundForm] = useState<Record<string, { reference: string; notes: string; amount: string }>>({});

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/admin/flexpay?q=${encodeURIComponent(q)}`);
  };

  const cancelPlan = async (planId: string) => {
    if (!confirm("Cancel this plan? Held funds will be released to the organizer. This cannot be undone.")) return;
    setBusy(planId);
    try {
      const res = await fetch("/api/admin/flexpay/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: planId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Plan cancelled.");
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message || "Failed to cancel plan.");
    } finally {
      setBusy(null);
    }
  };

  const processRefund = async (id: string, action: "approve" | "reject") => {
    const form = refundForm[id] || { reference: "", notes: "", amount: "" };
    setBusy(id);
    try {
      const res = await fetch("/api/admin/flexpay/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: id,
          action,
          notes: form.notes || undefined,
          reference: form.reference || undefined,
          amount: form.amount ? Number(form.amount) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(action === "approve" ? "Refund approved." : "Refund rejected.");
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message || "Failed to process refund.");
    } finally {
      setBusy(null);
    }
  };

  const isInProgress = (s: PlanStatus) => ["reserved", "active_installment", "fully_paid"].includes(s);
  const pendingRefunds = refunds.filter((r) => r.status === "pending");

  const allocFilter = allocQuery.trim().toLowerCase();
  const filteredAllocation = allocFilter
    ? allocationRows.filter((r) =>
        `${r.eventTitle} ${r.ticketTypeName}`.toLowerCase().includes(allocFilter),
      )
    : allocationRows;

  return (
    <div className="space-y-8">
      {/* Search + export */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <form onSubmit={submitSearch} className="flex gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by event, buyer email, or plan ID…"
              className="w-full bg-white border border-zinc-200 rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:border-orange-500"
            />
          </div>
          <button type="submit" className="px-4 py-2.5 rounded-xl bg-orange-500 text-white font-bold text-sm">Search</button>
        </form>
        <div className="flex gap-2">
          <a
            href="/api/admin/flexpay/export"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm font-bold text-zinc-700 hover:bg-zinc-50"
          >
            <Download className="w-4 h-4" /> Export plans
          </a>
          <a
            href="/api/admin/flexpay/export?view=allocation"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm font-bold text-zinc-700 hover:bg-zinc-50"
          >
            <Download className="w-4 h-4" /> Export allocation
          </a>
        </div>
      </div>

      {/* Pending refunds */}
      <div className="space-y-3">
        <h2 className="font-bold font-heading text-lg">Pending refund requests ({pendingRefunds.length})</h2>
        {pendingRefunds.length === 0 ? (
          <div className="glass-card p-8 text-center bg-white border border-[#80B0EC] text-sm text-zinc-500">No pending refund requests.</div>
        ) : (
          <div className="space-y-3">
            {pendingRefunds.map((r) => {
              const form = refundForm[r.id] || { reference: "", notes: "", amount: "" };
              const setForm = (patch: Partial<typeof form>) =>
                setRefundForm((prev) => ({ ...prev, [r.id]: { ...form, ...patch } }));
              const b = computeRefundBreakdown(r.amountRequested, r.reservationDeposit ?? 0);
              return (
                <div key={r.id} className="glass-card p-5 bg-white border border-[#80B0EC] space-y-3">
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <div>
                      <p className="font-bold text-zinc-900">{r.eventTitle}</p>
                      <p className="text-zinc-500">{r.buyer}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-zinc-500">Paid: <span className="font-bold text-zinc-800">{NGN(r.amountRequested)}</span></p>
                      <p className="text-zinc-500">Deposit (non-refundable): {NGN(b.deposit)}</p>
                      <p className="text-zinc-500">Fee: {NGN(b.processingFee)} · Default refund: <span className="font-bold text-orange-600">{NGN(b.refundable)}</span></p>
                    </div>
                  </div>

                  {/* Payout destination provided by the attendee for manual bank transfer */}
                  <div className="rounded-lg bg-orange-50 border border-orange-200 p-3 text-sm">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-orange-700 mb-1">Pay refund to</p>
                    {r.bankName || r.accountNumber || r.accountName ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1 text-zinc-700">
                        <p><span className="text-zinc-500">Bank:</span> <span className="font-semibold">{r.bankName || "—"}</span></p>
                        <p><span className="text-zinc-500">Account no:</span> <span className="font-semibold font-mono select-all">{r.accountNumber || "—"}</span></p>
                        <p><span className="text-zinc-500">Account name:</span> <span className="font-semibold">{r.accountName || "—"}</span></p>
                      </div>
                    ) : (
                      <p className="text-zinc-400 italic">No bank details on file (legacy request).</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={form.amount}
                      onChange={(e) => setForm({ amount: e.target.value })}
                      placeholder={`Amount (default ${b.refundable.toFixed(2)})`}
                      className="bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-500"
                    />
                    <input
                      value={form.reference}
                      onChange={(e) => setForm({ reference: e.target.value })}
                      placeholder="Refund reference"
                      className="bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-500"
                    />
                    <input
                      value={form.notes}
                      onChange={(e) => setForm({ notes: e.target.value })}
                      placeholder="Notes"
                      className="bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-orange-500"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      disabled={busy === r.id}
                      onClick={() => processRefund(r.id, "approve")}
                      className="px-4 py-2 rounded-lg bg-emerald-500 text-white font-bold text-sm disabled:opacity-50 inline-flex items-center gap-2"
                    >
                      {busy === r.id ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Approve
                    </button>
                    <button
                      disabled={busy === r.id}
                      onClick={() => processRefund(r.id, "reject")}
                      className="px-4 py-2 rounded-lg bg-rose-500 text-white font-bold text-sm disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Allocation overview */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-bold font-heading text-lg">
            Allocation overview{" "}
            <span className="text-sm font-normal text-zinc-500">
              ({filteredAllocation.length} ticket type{filteredAllocation.length === 1 ? "" : "s"})
            </span>
          </h2>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              value={allocQuery}
              onChange={(e) => setAllocQuery(e.target.value)}
              placeholder="Filter by event or ticket type…"
              className="w-full bg-white border border-zinc-200 rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>
        <div className="glass-card overflow-hidden bg-white border border-[#80B0EC]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#80B0EC] bg-zinc-50/50">
                  <th className="p-3 font-bold text-zinc-600">Event</th>
                  <th className="p-3 font-bold text-zinc-600">Ticket type</th>
                  <th className="p-3 font-bold text-zinc-600 text-right">Allocation</th>
                  <th className="p-3 font-bold text-zinc-600 text-right">Used</th>
                  <th className="p-3 font-bold text-zinc-600 text-right">Active plans</th>
                  <th className="p-3 font-bold text-zinc-600 text-right">Completed</th>
                  <th className="p-3 font-bold text-zinc-600 text-right">Cancelled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#80B0EC]">
                {filteredAllocation.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-zinc-500">No allocation activity.</td></tr>
                ) : (
                  filteredAllocation.map((r) => (
                    <tr key={`${r.eventId}::${r.ticketTypeName}`} className="hover:bg-zinc-50/50">
                      <td className="p-3 font-medium text-zinc-800">{r.eventTitle}</td>
                      <td className="p-3 text-zinc-700">{r.ticketTypeName}</td>
                      <td className="p-3 text-right text-zinc-700">
                        {r.allocation == null ? "Unlimited" : r.allocation.toLocaleString()}
                      </td>
                      <td className="p-3 text-right font-semibold text-zinc-800">{r.used.toLocaleString()}</td>
                      <td className="p-3 text-right text-zinc-700">{r.active.toLocaleString()}</td>
                      <td className="p-3 text-right text-emerald-600 font-semibold">{r.completed.toLocaleString()}</td>
                      <td className="p-3 text-right text-zinc-500">{r.cancelled.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Plans table */}
      <div className="space-y-3">
        <h2 className="font-bold font-heading text-lg">
          Plans <span className="text-sm font-normal text-zinc-500">(showing {shown} of {totalPlans})</span>
        </h2>
        <div className="glass-card overflow-hidden bg-white border border-[#80B0EC]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#80B0EC] bg-zinc-50/50">
                  <th className="p-3 font-bold text-zinc-600">Event</th>
                  <th className="p-3 font-bold text-zinc-600">Buyer</th>
                  <th className="p-3 font-bold text-zinc-600">Status</th>
                  <th className="p-3 font-bold text-zinc-600 text-right">Paid / Total</th>
                  <th className="p-3 font-bold text-zinc-600 text-right">Remaining</th>
                  <th className="p-3 font-bold text-zinc-600 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#80B0EC]">
                {plans.length === 0 ? (
                  <tr><td colSpan={6} className="p-8 text-center text-zinc-500">No plans match your search.</td></tr>
                ) : (
                  plans.map((p) => (
                    <tr key={p.id} className="hover:bg-zinc-50/50">
                      <td className="p-3 font-medium text-zinc-800">{p.eventTitle}</td>
                      <td className="p-3 text-zinc-600">{p.buyer}</td>
                      <td className="p-3 text-zinc-600">{PLAN_STATUS_LABEL[p.status]}</td>
                      <td className="p-3 text-right text-zinc-700">{NGN(p.paid)} / {NGN(p.total)}</td>
                      <td className="p-3 text-right font-bold text-orange-600">{NGN(p.remaining)}</td>
                      <td className="p-3 text-right">
                        {isInProgress(p.status) ? (
                          <button
                            disabled={busy === p.id}
                            onClick={() => cancelPlan(p.id)}
                            className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 font-bold text-xs disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        ) : (
                          <span className="text-xs text-zinc-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
