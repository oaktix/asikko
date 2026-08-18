"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { toast } from "sonner";
import { X, CalendarClock, Receipt } from "lucide-react";
import Progress from "@/components/ui/Progress";
import Celebrate from "@/components/ui/Celebrate";
import FlexPayPanel from "@/components/checkout/FlexPayPanel";
import RiderLinkPanel from "@/components/dashboard/RiderLinkPanel";
import { PLAN_STATUS_LABEL, REFUND_MIN_HOURS_BEFORE, type PlanStatus } from "@/lib/flexpay/constants";
import { computeRefundBreakdown } from "@/lib/flexpay/refund";

export interface PlanView {
  id: string;
  status: PlanStatus;
  rawStatus: PlanStatus;
  eventTitle: string;
  eventSlug: string;
  eventBanner: string | null;
  ticketTypeName: string;
  quantity: number;
  total: number;
  paid: number;
  remaining: number;
  percent: number;
  deadline: string;
  completedAt: string | null;
  riderEnabled?: boolean;
  installments: { amount: number; paidAt: string | null; reference: string | null; settlementStatus: string; paidByName?: string | null; paidByEmail?: string | null }[];
}

const NGN = (n: number) => `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

function countdown(deadline: string): string {
  const ms = new Date(deadline).getTime() - Date.now();
  if (ms <= 0) return "Event started";
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  if (d > 0) return `${d} day${d === 1 ? "" : "s"} left`;
  if (h > 0) return `${h} hour${h === 1 ? "" : "s"} left`;
  return "Less than an hour left";
}

const STATUS_STYLE: Record<PlanStatus, string> = {
  reserved: "bg-amber-100 text-amber-700",
  active_installment: "bg-orange-100 text-orange-700",
  fully_paid: "bg-emerald-100 text-emerald-700",
  ticket_issued: "bg-emerald-100 text-emerald-700",
  cancelled_incomplete: "bg-zinc-200 text-zinc-600",
  refunded: "bg-blue-100 text-blue-700",
};

type Tab = "active" | "completed" | "cancelled";
const TAB_OF: Record<PlanStatus, Tab> = {
  reserved: "active",
  active_installment: "active",
  fully_paid: "active",
  ticket_issued: "completed",
  cancelled_incomplete: "cancelled",
  refunded: "cancelled",
};

export default function FlexPayDashboard({
  plans,
  justCompleted,
  buyer,
}: {
  plans: PlanView[];
  justCompleted: boolean;
  buyer: { email: string; fullName: string | null; phone: string | null };
}) {
  const [tab, setTab] = useState<Tab>("active");
  const [continuePlan, setContinuePlan] = useState<PlanView | null>(null);
  const [refundBusy, setRefundBusy] = useState<string | null>(null);
  const [refundPlan, setRefundPlan] = useState<PlanView | null>(null);
  const [refundForm, setRefundForm] = useState({ bankName: "", accountNumber: "", accountName: "" });

  const submitRefund = async () => {
    if (!refundPlan) return;
    const { bankName, accountNumber, accountName } = refundForm;
    if (!bankName.trim() || !accountNumber.trim() || !accountName.trim()) {
      toast.error("Please fill in your bank name, account number, and account holder name.");
      return;
    }
    setRefundBusy(refundPlan.id);
    try {
      const res = await fetch("/api/flexpay/refund-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_id: refundPlan.id,
          bank_name: bankName.trim(),
          account_number: accountNumber.trim(),
          account_name: accountName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Refund request submitted. Our team will review it within ~24 hours.");
      setRefundPlan(null);
      setRefundForm({ bankName: "", accountNumber: "", accountName: "" });
    } catch (err) {
      toast.error((err as Error).message || "Couldn't submit refund request.");
    } finally {
      setRefundBusy(null);
    }
  };

  useEffect(() => {
    if (justCompleted) {
      toast.success("🎉 Congratulations! Your ticket is ready.", {
        description: "Your QR ticket has been generated and is in your Tickets dashboard.",
      });
    }
  }, [justCompleted]);

  const counts = useMemo(() => {
    const c = { active: 0, completed: 0, cancelled: 0 };
    plans.forEach((p) => (c[TAB_OF[p.status]] += 1));
    return c;
  }, [plans]);

  const visible = plans.filter((p) => TAB_OF[p.status] === tab);
  const firstName = buyer.fullName?.split(" ")[0];
  const lastName = buyer.fullName?.split(" ").slice(1).join(" ");

  const tabs: { key: Tab; label: string }[] = [
    { key: "active", label: `Active (${counts.active})` },
    { key: "completed", label: `Completed (${counts.completed})` },
    { key: "cancelled", label: `Cancelled (${counts.cancelled})` },
  ];

  return (
    <div className="space-y-6">
      <Celebrate run={justCompleted} />

      {justCompleted && (
        <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700">
          <p className="font-bold text-lg">🎉 Congratulations! Your ticket is ready.</p>
          <p className="text-sm mt-1">Your reservation is complete. Your QR ticket is now available in your{" "}
            <Link href="/dashboard/tickets" className="underline font-bold">Tickets dashboard</Link>.
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#80B0EC]">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-bold border-b-2 -mb-px transition ${
              tab === t.key ? "border-orange-500 text-orange-600" : "border-transparent text-zinc-500 hover:text-zinc-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="glass-card p-12 text-center bg-white border border-[#80B0EC]">
          <p className="font-bold text-zinc-700">No {tab} plans yet</p>
          <p className="text-zinc-500 text-sm mt-1">
            {tab === "active"
              ? "Reserve an eligible event with just 30% upfront and it'll show here."
              : tab === "completed"
              ? "Completed reservations will appear here."
              : "Cancelled plans are kept here for your records."}
          </p>
          <Link href="/events" className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-[#0249E1] text-white font-bold">
            Explore events
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visible.map((p) => (
            <div key={p.id} className="glass-card bg-white border border-[#80B0EC] overflow-hidden flex flex-col">
              {p.eventBanner && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.eventBanner} alt={p.eventTitle} className="w-full h-32 object-cover" />
              )}
              <div className="p-5 space-y-4 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-zinc-900 leading-tight">{p.eventTitle}</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">{p.quantity}× {p.ticketTypeName}</p>
                  </div>
                  <span className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full ${STATUS_STYLE[p.status]}`}>
                    {PLAN_STATUS_LABEL[p.status]}
                  </span>
                </div>

                <div>
                  <Progress value={p.percent} />
                  <div className="flex justify-between text-xs mt-1.5">
                    <span className="font-bold text-orange-600">{p.percent}% Paid</span>
                    <span className="text-zinc-500">{NGN(p.paid)} of {NGN(p.total)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <div>
                    <p className="text-[11px] text-zinc-500 uppercase font-bold tracking-wide">Remaining</p>
                    <p className="font-bold text-zinc-900">{NGN(p.remaining)}</p>
                  </div>
                  {TAB_OF[p.status] === "active" && (
                    <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <CalendarClock className="w-4 h-4" /> {countdown(p.deadline)}
                    </div>
                  )}
                </div>

                {/* Payment history */}
                {p.installments.length > 0 && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-zinc-500 font-semibold flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5" /> Payment history ({p.installments.length})
                    </summary>
                    <ul className="mt-2 space-y-1.5 border-l-2 border-orange-100 pl-3">
                      {p.installments.map((i, idx) => (
                        <li key={idx} className="flex justify-between text-zinc-600">
                          <span>
                            {i.paidAt ? new Date(i.paidAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—"}
                            {i.paidByName && <span className="text-orange-600 ml-1.5">({i.paidByName})</span>}
                          </span>
                          <span className="font-bold">{NGN(i.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                {/* Rider — allow someone else to contribute */}
                {(p.status === "reserved" || p.status === "active_installment") && (
                  <RiderLinkPanel
                    planId={p.id}
                    initiallyEnabled={!!(p as PlanView & { riderEnabled?: boolean }).riderEnabled}
                    eventTitle={p.eventTitle}
                  />
                )}

                <div className="mt-auto pt-2">
                  {TAB_OF[p.status] === "active" && p.remaining > 0 ? (
                    <div className="space-y-2">
                      <button
                        onClick={() => setContinuePlan(p)}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-500 to-[#0249E1] text-white font-bold transition hover:opacity-95"
                      >
                        Continue Payment
                      </button>
                      {/* Only not-fully-paid plans qualify for a refund (funds still in escrow). */}
                      {p.installments.length > 1 &&
                        (new Date(p.deadline).getTime() - new Date().getTime()) / 3_600_000 >= REFUND_MIN_HOURS_BEFORE && (
                        <button
                          onClick={() => { setRefundForm({ bankName: "", accountNumber: "", accountName: "" }); setRefundPlan(p); }}
                          disabled={refundBusy === p.id}
                          className="w-full py-2 rounded-xl border border-zinc-200 text-zinc-600 font-semibold text-xs hover:bg-zinc-50 disabled:opacity-50"
                        >
                          {refundBusy === p.id ? "Submitting…" : "Request refund"}
                        </button>
                      )}
                    </div>
                  ) : p.status === "ticket_issued" ? (
                    <Link href="/dashboard/tickets" className="block text-center w-full py-3 rounded-xl bg-emerald-500 text-white font-bold">
                      View ticket
                    </Link>
                  ) : (
                    <p className="text-center text-xs text-zinc-400 py-2">Kept for your records.</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Continue payment modal — portal to body to escape transformed/sticky ancestors */}
      {continuePlan && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setContinuePlan(null)} />
          <div className="w-full max-w-md p-5 sm:p-7 max-h-[90vh] overflow-y-auto overflow-x-hidden relative z-10 bg-white border border-zinc-200 rounded-2xl shadow-2xl text-zinc-800">
            <button aria-label="Close" onClick={() => setContinuePlan(null)} className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-600">
              <X className="w-6 h-6" />
            </button>
            <div className="mb-5">
              <p className="text-xs text-orange-600 font-bold uppercase tracking-widest mb-1">{continuePlan.eventTitle}</p>
              <h2 className="text-2xl font-bold font-heading text-zinc-900">Continue payment</h2>
            </div>
            <FlexPayPanel
              total={continuePlan.total}
              alreadyPaid={continuePlan.paid}
              minNow={continuePlan.remaining <= 100 ? continuePlan.remaining : 100}
              deadline={continuePlan.deadline}
              email={buyer.email}
              firstName={firstName}
              lastName={lastName}
              phone={buyer.phone ?? undefined}
              description={`Installment for ${continuePlan.quantity}x ${continuePlan.ticketTypeName}`}
              eventTitle={continuePlan.eventTitle}
              buildInitBody={(amt) => ({ plan_id: continuePlan.id, amount: amt })}
              onSuccess={() => {
                window.location.href = "/dashboard/flexpay?paid=1";
              }}
            />
          </div>
        </div>,
        document.body,
      )}

      {/* Refund request modal — collects bank details for manual payout */}
      {refundPlan && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setRefundPlan(null)} />
          <div className="w-full max-w-md p-5 sm:p-7 max-h-[90vh] overflow-y-auto overflow-x-hidden relative z-10 bg-white border border-zinc-200 rounded-2xl shadow-2xl text-zinc-800">
            <button aria-label="Close" onClick={() => setRefundPlan(null)} className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-600">
              <X className="w-6 h-6" />
            </button>
            <div className="mb-4">
              <p className="text-xs text-orange-600 font-bold uppercase tracking-widest mb-1">{refundPlan.eventTitle}</p>
              <h2 className="text-2xl font-bold font-heading text-zinc-900">Request a refund</h2>
            </div>
            {(() => {
              const deposit = Number(refundPlan.installments[0]?.amount ?? 0);
              const b = computeRefundBreakdown(refundPlan.paid, deposit);
              return (
                <>
                  <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-relaxed">
                    <p className="font-bold mb-1">Heads up: your reservation deposit is non-refundable.</p>
                    Your first payment secured your ticket and was committed to the organizer, so it can&apos;t be refunded.
                    Only installments paid after it qualify, less processing fees. Refunds are sent manually by bank transfer.
                  </div>
                  <div className="mb-4 rounded-xl bg-zinc-50 border border-zinc-200 p-3 text-sm">
                    <div className="flex justify-between gap-3"><span className="text-zinc-500">Total paid</span><span className="font-semibold">{NGN(b.totalPaid)}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-zinc-500">Reservation deposit (non-refundable)</span><span className="font-semibold">– {NGN(b.deposit)}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-zinc-500">Processing fees</span><span className="font-semibold">– {NGN(b.processingFee)}</span></div>
                    <div className="flex justify-between gap-3 mt-1 pt-2 border-t border-zinc-200">
                      <span className="font-bold text-zinc-800">Estimated refund</span>
                      <span className="font-bold text-orange-600">{NGN(b.refundable)}</span>
                    </div>
                  </div>
                </>
              );
            })()}
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Bank name</label>
                <input
                  value={refundForm.bankName}
                  onChange={(e) => setRefundForm((f) => ({ ...f, bankName: e.target.value }))}
                  placeholder="e.g. Access Bank"
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-orange-500 text-zinc-800"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Account number</label>
                <input
                  value={refundForm.accountNumber}
                  inputMode="numeric"
                  onChange={(e) => setRefundForm((f) => ({ ...f, accountNumber: e.target.value.replace(/[^0-9]/g, "") }))}
                  placeholder="0123456789"
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-orange-500 text-zinc-800"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Account holder name</label>
                <input
                  value={refundForm.accountName}
                  onChange={(e) => setRefundForm((f) => ({ ...f, accountName: e.target.value }))}
                  placeholder="Name on the account"
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-orange-500 text-zinc-800"
                />
              </div>
            </div>
            <button
              onClick={submitRefund}
              disabled={refundBusy === refundPlan.id}
              className="mt-5 w-full py-3 rounded-xl bg-gradient-to-r from-orange-500 to-[#0249E1] text-white font-bold disabled:opacity-50"
            >
              {refundBusy === refundPlan.id ? "Submitting…" : "Submit refund request"}
            </button>
            <p className="text-center text-[11px] text-zinc-400 mt-2">Reviewed within ~24 hours. Refunds apply to the whole plan.</p>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
