"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search, CheckCircle2, XCircle, Loader2, Flag, Download } from "lucide-react";

export interface FlaggedConversionRow {
  id: string;
  eventTitle: string;
  affiliateName: string;
  buyerName: string;
  ticketValue: number;
  commission: number;
  flagReason: string | null;
  createdAt: string;
}

export interface AllocationRow {
  eventTitle: string;
  affiliateName: string;
  status: string;
  ticketsSold: number;
  revenue: number;
  commission: number;
}

/**
 * Asikko Amplify — admin console (client).
 *
 * Flagged-conversion review queue (Approve / Reject → POST
 * /api/admin/amplify/review) + a searchable per (event, affiliate) allocation
 * table with a CSV export of the current view.
 */
export default function AmplifyConsole({
  flagged,
  allocations,
}: {
  flagged: FlaggedConversionRow[];
  allocations: AllocationRow[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allocations;
    return allocations.filter(
      (a) =>
        a.eventTitle.toLowerCase().includes(q) ||
        a.affiliateName.toLowerCase().includes(q),
    );
  }, [query, allocations]);

  const review = async (conversionId: string, action: "approve" | "reject") => {
    setBusy(conversionId + action);
    try {
      const res = await fetch("/api/admin/amplify/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversionId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Action failed.");
        setBusy(null);
        return;
      }
      toast.success(action === "approve" ? "Conversion approved." : "Conversion rejected.");
      router.refresh();
    } catch {
      toast.error("Something went wrong.");
      setBusy(null);
    }
  };

  const exportCsv = () => {
    const header = [
      "Event",
      "Affiliate",
      "Status",
      "Tickets Sold",
      "Revenue (NGN)",
      "Commission (NGN)",
    ];
    const cell = (v: unknown) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [header.map(cell).join(",")];
    for (const a of filtered) {
      lines.push(
        [a.eventTitle, a.affiliateName, a.status, a.ticketsSold, a.revenue, a.commission]
          .map(cell)
          .join(","),
      );
    }
    const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "amplify-allocations.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Flagged queue */}
      <section className="glass-card p-5 bg-white border border-[#80B0EC] shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-500 mb-4 flex items-center gap-1.5">
          <Flag className="w-4 h-4 text-rose-500" /> Flagged Conversions ({flagged.length})
        </h2>
        {flagged.length === 0 ? (
          <p className="text-sm text-zinc-400">No flagged conversions awaiting review.</p>
        ) : (
          <div className="space-y-3">
            {flagged.map((f) => (
              <div
                key={f.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3"
              >
                <div className="min-w-0 text-sm">
                  <p className="font-bold text-zinc-800 truncate">{f.eventTitle}</p>
                  <p className="text-zinc-500 text-xs">
                    Affiliate <span className="font-semibold">{f.affiliateName}</span> · Buyer{" "}
                    {f.buyerName} · ₦{f.ticketValue.toLocaleString()} ticket · ₦
                    {f.commission.toLocaleString()} commission
                  </p>
                  {f.flagReason && (
                    <p className="text-rose-600 text-xs mt-0.5 font-semibold">
                      Reason: {f.flagReason}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => review(f.id, "approve")}
                    disabled={busy === f.id + "approve"}
                    className="inline-flex items-center gap-1 h-9 px-3 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-60"
                  >
                    {busy === f.id + "approve" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Approve
                  </button>
                  <button
                    onClick={() => review(f.id, "reject")}
                    disabled={busy === f.id + "reject"}
                    className="inline-flex items-center gap-1 h-9 px-3 rounded-lg text-xs font-bold bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 disabled:opacity-60"
                  >
                    {busy === f.id + "reject" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Allocation table */}
      <section className="glass-card p-5 bg-white border border-[#80B0EC] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-zinc-500">
            Event × Affiliate Allocations
          </h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search event or affiliate"
                className="h-9 pl-8 pr-3 rounded-lg border border-[#80B0EC] text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold border border-[#80B0EC] text-zinc-700 hover:border-indigo-400 hover:text-indigo-600 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-zinc-400">No allocations found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-zinc-400 border-b border-[#80B0EC]">
                  <th className="text-left font-bold py-2 pr-3">Event</th>
                  <th className="text-left font-bold py-2 px-2">Affiliate</th>
                  <th className="text-left font-bold py-2 px-2">Status</th>
                  <th className="text-right font-bold py-2 px-2">Sold</th>
                  <th className="text-right font-bold py-2 px-2">Revenue</th>
                  <th className="text-right font-bold py-2 pl-2">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((a, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="py-2 pr-3 font-semibold text-zinc-800">{a.eventTitle}</td>
                    <td className="py-2 px-2 text-zinc-700">{a.affiliateName}</td>
                    <td className="py-2 px-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          a.status === "active"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-zinc-100 text-zinc-500"
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-zinc-500">
                      {a.ticketsSold}
                    </td>
                    <td className="py-2 px-2 text-right tabular-nums text-zinc-700 font-semibold">
                      ₦{a.revenue.toLocaleString()}
                    </td>
                    <td className="py-2 pl-2 text-right tabular-nums text-[#0249E1] font-semibold">
                      ₦{a.commission.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
