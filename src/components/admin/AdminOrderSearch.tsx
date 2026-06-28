"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, Loader2, Package, Ticket as TicketIcon } from "lucide-react";

interface OrderResult {
  id: string;
  order_number: string | null;
  status: string | null;
  settlement_status: string | null;
  total: number | null;
  quantity: number | null;
  reference: string | null;
  created_at: string | null;
  event_id: string | null;
  event_title: string | null;
  purchaser_name: string | null;
  purchaser_email: string | null;
}

interface TicketResult {
  id: string;
  ticket_ref: string | null;
  unique_code: string | null;
  status: string | null;
  scanned_at: string | null;
  order_id: string | null;
  order_number: string | null;
  event_id: string | null;
  event_title: string | null;
  holder_name: string | null;
  holder_email: string | null;
}

export default function AdminOrderSearch() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [orders, setOrders] = useState<OrderResult[]>([]);
  const [tickets, setTickets] = useState<TicketResult[]>([]);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) {
      setError("Enter at least 2 characters to search.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/orders/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setOrders(data.orders || []);
      setTickets(data.tickets || []);
      setSearched(true);
    } catch (err) {
      console.error("Admin order search failed:", err);
      setError((err as Error).message || "Search failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={runSearch}
        className="flex flex-col sm:flex-row gap-3 bg-[var(--color-bg)] border border-[var(--color-muted)]/40 p-6 rounded-2xl"
      >
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Order number, ticket ref, name, email, or reference..."
            className="w-full bg-white dark:bg-white/5 border border-zinc-300 dark:border-white/10 rounded-xl pl-12 pr-4 py-3 focus:outline-none focus:border-indigo-600 dark:focus:border-indigo-500 transition-colors placeholder:text-zinc-500 text-zinc-900 dark:text-white text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-black dark:bg-white text-white dark:text-black font-bold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors text-sm disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Search
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      {searched && !loading && (
        <>
          {/* Orders */}
          <div className="glass-card overflow-hidden border-zinc-200 dark:border-transparent bg-white dark:bg-white/5">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/10 flex items-center gap-2">
              <Package className="w-4 h-4 text-indigo-500" />
              <h2 className="font-bold text-zinc-900 dark:text-white">Orders ({orders.length})</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-white/10 text-xs uppercase font-bold text-zinc-600 dark:text-zinc-400">
                    <th className="p-4">Order</th>
                    <th className="p-4">Purchaser</th>
                    <th className="p-4">Event</th>
                    <th className="p-4">Qty</th>
                    <th className="p-4">Total</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Settlement</th>
                    <th className="p-4">Reference</th>
                    <th className="p-4">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.length === 0 ? (
                    <tr><td colSpan={9} className="p-8 text-center text-zinc-500">No matching orders.</td></tr>
                  ) : (
                    orders.map((o) => (
                      <tr key={o.id} className="border-b border-zinc-200 dark:border-white/5 hover:bg-zinc-50 dark:hover:bg-white/5 text-zinc-900 dark:text-white">
                        <td className="p-4 font-mono text-xs">{o.order_number || o.id.slice(0, 8)}</td>
                        <td className="p-4">
                          <div className="font-medium">{o.purchaser_name || "—"}</div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">{o.purchaser_email || ""}</div>
                        </td>
                        <td className="p-4">
                          {o.event_id ? (
                            <Link href={`/admin/events/${o.event_id}`} className="text-indigo-600 dark:text-indigo-400 hover:underline">
                              {o.event_title || "Event"}
                            </Link>
                          ) : (
                            o.event_title || "—"
                          )}
                        </td>
                        <td className="p-4">{o.quantity ?? "—"}</td>
                        <td className="p-4 font-bold">₦{Number(o.total || 0).toLocaleString()}</td>
                        <td className="p-4 capitalize">{o.status || "—"}</td>
                        <td className="p-4 capitalize">{o.settlement_status || "—"}</td>
                        <td className="p-4 font-mono text-xs text-zinc-500 dark:text-zinc-400">{o.reference || "—"}</td>
                        <td className="p-4 text-xs text-zinc-500 dark:text-zinc-400">
                          {o.created_at ? new Date(o.created_at).toLocaleString() : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tickets */}
          <div className="glass-card overflow-hidden border-zinc-200 dark:border-transparent bg-white dark:bg-white/5">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/10 flex items-center gap-2">
              <TicketIcon className="w-4 h-4 text-indigo-500" />
              <h2 className="font-bold text-zinc-900 dark:text-white">Tickets ({tickets.length})</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-white/10 text-xs uppercase font-bold text-zinc-600 dark:text-zinc-400">
                    <th className="p-4">Ticket Ref</th>
                    <th className="p-4">Holder</th>
                    <th className="p-4">Event</th>
                    <th className="p-4">Order</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Checked In</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.length === 0 ? (
                    <tr><td colSpan={6} className="p-8 text-center text-zinc-500">No matching tickets.</td></tr>
                  ) : (
                    tickets.map((t) => (
                      <tr key={t.id} className="border-b border-zinc-200 dark:border-white/5 hover:bg-zinc-50 dark:hover:bg-white/5 text-zinc-900 dark:text-white">
                        <td className="p-4 font-mono text-xs">{t.ticket_ref || t.unique_code || t.id.slice(0, 8)}</td>
                        <td className="p-4">
                          <div className="font-medium">{t.holder_name || "—"}</div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">{t.holder_email || ""}</div>
                        </td>
                        <td className="p-4">
                          {t.event_id ? (
                            <Link href={`/admin/events/${t.event_id}`} className="text-indigo-600 dark:text-indigo-400 hover:underline">
                              {t.event_title || "Event"}
                            </Link>
                          ) : (
                            t.event_title || "—"
                          )}
                        </td>
                        <td className="p-4 font-mono text-xs text-zinc-500 dark:text-zinc-400">{t.order_number || "—"}</td>
                        <td className="p-4 capitalize">{t.status || "—"}</td>
                        <td className="p-4">
                          {t.scanned_at ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold uppercase bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" title={new Date(t.scanned_at).toLocaleString()}>
                              Yes
                            </span>
                          ) : (
                            <span className="text-xs text-zinc-400 dark:text-zinc-500">No</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
