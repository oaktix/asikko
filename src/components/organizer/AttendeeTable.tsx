"use client";

import { useEffect, useState } from "react";
import { Search, Download, ArrowUpDown, Check, X, Loader2, ArrowRightLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchOrganizerAttendees } from "@/lib/organizer/refresh";

interface Profile {
  id?: string;
  full_name?: string | null;
  email?: string | null;
}

interface Event {
  id: string;
  title: string;
}

interface TicketType {
  name: string;
  price: number;
  early_bird_price?: number | null;
  early_bird_capacity?: number | null;
  description?: string;
  perks?: string[];
  is_closed?: boolean;
  capacity?: number;
  sold_count?: number;
  early_bird_until?: string;
}

interface Order {
  id?: string;
  order_number?: string | null;
  purchaser_id?: string | null;
  purchaser?: Profile | null;
}

interface Transfer {
  to_name?: string | null;
  to_email?: string | null;
  status?: string | null;
  created_at?: string | null;
  responded_at?: string | null;
}

interface Ticket {
  id: string;
  event_id: string;
  unique_code?: string;
  ticket_ref?: string | null;
  price_paid?: number;
  status?: string;
  registration_status?: string;
  registration?: Record<string, unknown> | null;
  scanned_at?: string | null;
  holder_id?: string | null;
  holder_name?: string | null;
  holder_email?: string | null;
  profiles?: Profile | null;
  events?: Event | null;
  ticket_type?: TicketType | null;
  order?: Order | null;
  transfer?: Transfer | null;
}

interface AttendeeTableProps {
  initialTickets: Ticket[];
  events: Event[];
  /** Pre-select the registration-status filter (e.g. "pending" for approvals view). */
  initialRegStatus?: string | null;
}

type RegAction = "approve" | "reject" | "waitlist";

const REG_STATUSES = ["approved", "pending", "waitlist", "rejected"] as const;

const regBadgeClasses: Record<string, string> = {
  approved: "bg-bamboo-100 dark:bg-bamboo-500/10 text-bamboo-700 dark:text-bamboo-400",
  pending: "bg-gold-100 dark:bg-gold-500/10 text-gold-700 dark:text-gold-400",
  waitlist: "bg-flame-100 dark:bg-flame-500/10 text-flame-700 dark:text-flame-400",
  rejected: "bg-[#FF3D1F] dark:bg-[#FF3D1F]/10 text-flame-700 dark:text-flame-400",
};

/**
 * Resolve a ticket's display holder. The Orders model splits purchaser from
 * holder; legacy tickets (holder_* null) fall back to the buyer profile.
 */
function holderName(t: Ticket): string {
  return t.holder_name || t.profiles?.full_name || "Anonymous";
}
function holderEmail(t: Ticket): string {
  return t.holder_email || t.profiles?.email || "";
}
function purchaserName(t: Ticket): string {
  return t.order?.purchaser?.full_name || t.profiles?.full_name || "—";
}
function purchaserEmail(t: Ticket): string {
  return t.order?.purchaser?.email || t.profiles?.email || "";
}

/** Flatten a ticket's registration answers into a readable string. */
function registrationSummary(reg: Record<string, unknown> | null | undefined): string {
  if (!reg || typeof reg !== "object") return "";
  const parts: string[] = [];
  for (const [k, v] of Object.entries(reg)) {
    if (v === null || v === undefined || v === "") continue;
    const value = Array.isArray(v) ? v.join(", ") : String(v);
    parts.push(`${k}: ${value}`);
  }
  return parts.join(" • ");
}

/**
 * CSV cell builder with formula-injection guard. A cell beginning with = + - @
 * (or tab/CR) can execute in Excel/Sheets — prefix with an apostrophe to
 * neutralise it. Mirrors the pattern in src/app/api/organizer/amplify/export.
 */
function csvCell(value: unknown): string {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export default function AttendeeTable({ initialTickets, events, initialRegStatus }: AttendeeTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedEvent, setSelectedEvent] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState(initialRegStatus || "all");
  const [tickets, setTickets] = useState(initialTickets);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    const channel = supabase
      .channel("organizer-attendees-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tickets" },
        async () => {
          // Re-query server-side via the service-role endpoint so the realtime
          // refresh is not gated on the anon-client's RLS evaluation (mirrors
          // the admin list components). A failed refresh returns null and keeps
          // the current rows rather than wiping the table.
          const data = await fetchOrganizerAttendees();
          if (data !== null) {
            setTickets(data as unknown as Ticket[]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const handleSort = (key: string) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key, direction });

    const sortedTickets = [...tickets].sort((a, b) => {
      let valA = "";
      let valB = "";

      if (key === "name") {
        valA = holderName(a);
        valB = holderName(b);
      } else if (key === "email") {
        valA = holderEmail(a);
        valB = holderEmail(b);
      } else if (key === "event") {
        valA = a.events?.title || "";
        valB = b.events?.title || "";
      } else if (key === "code") {
        valA = a.ticket_ref || a.unique_code || "";
        valB = b.ticket_ref || b.unique_code || "";
      } else if (key === "order") {
        valA = a.order?.order_number || "";
        valB = b.order?.order_number || "";
      }

      if (valA < valB) return direction === "asc" ? -1 : 1;
      if (valA > valB) return direction === "asc" ? 1 : -1;
      return 0;
    });

    setTickets(sortedTickets);
  };

  const filteredTickets = tickets.filter((t) => {
    const search = searchTerm.toLowerCase();
    const haystack = [
      holderName(t),
      holderEmail(t),
      purchaserName(t),
      purchaserEmail(t),
      t.unique_code || "",
      t.ticket_ref || "",
      t.order?.order_number || "",
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = haystack.includes(search);
    const matchesEvent = selectedEvent === "all" || t.event_id === selectedEvent;
    const reg = t.registration_status || "approved";
    const matchesStatus = selectedStatus === "all" || reg === selectedStatus;

    return matchesSearch && matchesEvent && matchesStatus;
  });

  /** POST a registration action and optimistically update local state. */
  const runAction = async (action: RegAction, ids: string[]) => {
    if (ids.length === 0) return;
    const nextStatus = action === "approve" ? "approved" : action === "reject" ? "rejected" : "waitlist";

    setPendingIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });

    try {
      const res = await fetch(`/api/organizer/registrations/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_ids: ids }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Action failed");
      }
      setTickets((prev) =>
        prev.map((t) => (ids.includes(t.id) ? { ...t, registration_status: nextStatus } : t))
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    } catch (err) {
      console.error("Registration action failed:", err);
      alert((err as Error).message || "Action failed");
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const visibleIds = filteredTickets.map((t) => t.id);
    const allSelected = visibleIds.every((id) => selectedIds.has(id)) && visibleIds.length > 0;
    setSelectedIds(() => (allSelected ? new Set() : new Set(visibleIds)));
  };

  const runBulk = async (action: RegAction) => {
    setBulkBusy(true);
    await runAction(action, Array.from(selectedIds));
    setBulkBusy(false);
  };

  const exportCSV = () => {
    const headers = [
      "Purchaser Name",
      "Purchaser Email",
      "Order Number",
      "Holder Name",
      "Holder Email",
      "Event",
      "Ticket Ref",
      "Tier",
      "Price Paid (NGN)",
      "Status",
      "Registration",
      "Checked In",
      "Checked In At",
      "Registration Answers",
      "Transfer",
    ];

    const rows = filteredTickets.map((t) => [
      purchaserName(t),
      purchaserEmail(t),
      t.order?.order_number || "",
      holderName(t),
      holderEmail(t),
      t.events?.title || "",
      t.ticket_ref || t.unique_code || "",
      t.ticket_type?.name || "General Admission",
      Number(t.price_paid || 0),
      t.status || "active",
      t.registration_status || "approved",
      t.scanned_at ? "Yes" : "No",
      t.scanned_at ? new Date(t.scanned_at).toLocaleString() : "",
      registrationSummary(t.registration),
      t.transfer
        ? `${t.transfer.status || "pending"} → ${t.transfer.to_name || t.transfer.to_email || ""}`
        : "",
    ]);

    const csvContent =
      [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");

    const blob = new Blob(["﻿" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    // Runs in click-handler scope (not render) — react-hooks/purity cannot
    // see through the closure.
    // eslint-disable-next-line react-hooks/purity
    link.setAttribute("download", `attendees_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const allVisibleSelected =
    filteredTickets.length > 0 && filteredTickets.every((t) => selectedIds.has(t.id));

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-5 md:p-6 rounded-[20px] shadow-sm">
        <div className="flex-1 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, email, order, or ticket ref..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-full pl-11 pr-4 py-2.5 focus:outline-none focus:border-black dark:focus:border-white transition-colors placeholder:text-zinc-400 dark:placeholder:text-zinc-500 text-zinc-900 dark:text-white text-sm"
            />
          </div>
          <select
            title="Filter by event"
            aria-label="Filter by event"
            value={selectedEvent}
            onChange={(e) => setSelectedEvent(e.target.value)}
            className="bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-full px-4 py-2.5 focus:outline-none focus:border-black dark:focus:border-white transition-colors text-sm text-zinc-900 dark:text-zinc-200"
          >
            <option value="all">All Events</option>
            {events.map((e) => (
              <option key={e.id} value={e.id} className="dark:bg-[#16181A] dark:text-white">{e.title}</option>
            ))}
          </select>
          <select
            title="Filter by registration status"
            aria-label="Filter by registration status"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-full px-4 py-2.5 focus:outline-none focus:border-black dark:focus:border-white transition-colors text-sm text-zinc-900 dark:text-zinc-200 capitalize"
          >
            <option value="all">All Statuses</option>
            {REG_STATUSES.map((s) => (
              <option key={s} value={s} className="capitalize dark:bg-[#16181A] dark:text-white">{s}</option>
            ))}
          </select>
        </div>
        <button
          onClick={exportCSV}
          className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-black dark:bg-white text-white dark:text-black font-semibold hover:opacity-90 transition-opacity text-sm shrink-0 shadow-sm"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      {/* Bulk action bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-flame-500/10 border border-flame-500/20 px-6 py-4 rounded-[20px]">
          <span className="text-sm font-semibold text-flame-700 dark:text-flame-400">
            {selectedIds.size} attendee{selectedIds.size > 1 ? "s" : ""} selected
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => runBulk("approve")}
              disabled={bulkBusy}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-bamboo-600 text-white text-xs font-semibold hover:bg-bamboo-700 transition-colors disabled:opacity-50"
            >
              {bulkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Approve selected
            </button>
            <button
              onClick={() => runBulk("reject")}
              disabled={bulkBusy}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#FF3D1F] text-white text-xs font-semibold hover:bg-[#e0351b] transition-colors disabled:opacity-50"
            >
              {bulkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />} Reject selected
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="rounded-[20px] overflow-hidden border border-black/[0.08] dark:border-white/10 bg-white dark:bg-[#16181A]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/10 text-xs uppercase font-semibold text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-white/[0.02]">
                <th className="p-4 w-10">
                  <input
                    type="checkbox"
                    title="Select all"
                    aria-label="Select all"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-zinc-300 dark:border-white/20 text-flame-600 focus:ring-flame-600 focus:ring-offset-0 cursor-pointer"
                  />
                </th>
                <th className="p-4 cursor-pointer hover:text-zinc-900 dark:hover:text-white transition-colors" onClick={() => handleSort("name")}>
                  <div className="flex items-center gap-1">Attendee <ArrowUpDown className="w-3 h-3" /></div>
                </th>
                <th className="p-4 cursor-pointer hover:text-zinc-900 dark:hover:text-white transition-colors" onClick={() => handleSort("order")}>
                  <div className="flex items-center gap-1">Order <ArrowUpDown className="w-3 h-3" /></div>
                </th>
                <th className="p-4">Purchaser</th>
                <th className="p-4 cursor-pointer hover:text-zinc-900 dark:hover:text-white transition-colors" onClick={() => handleSort("event")}>
                  <div className="flex items-center gap-1">Event <ArrowUpDown className="w-3 h-3" /></div>
                </th>
                <th className="p-4 cursor-pointer hover:text-zinc-900 dark:hover:text-white transition-colors" onClick={() => handleSort("code")}>
                  <div className="flex items-center gap-1">Ref <ArrowUpDown className="w-3 h-3" /></div>
                </th>
                <th className="p-4">Tier</th>
                <th className="p-4">Answers</th>
                <th className="p-4">Price</th>
                <th className="p-4">Check-in</th>
                <th className="p-4">Status</th>
                <th className="p-4">Reg</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={13} className="p-12 text-center text-sm text-zinc-500">
                    No attendees found.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => {
                  const reg = t.registration_status || "approved";
                  const busy = pendingIds.has(t.id);
                  const canAct = reg === "pending" || reg === "waitlist";
                  const regSummary = registrationSummary(t.registration);
                  return (
                    <tr key={t.id} className="hover:bg-zinc-50/70 dark:hover:bg-white/[0.03] transition-colors text-sm text-zinc-900 dark:text-white align-top">
                      <td className="p-4">
                        <input
                          type="checkbox"
                          title="Select row"
                          aria-label="Select row"
                          checked={selectedIds.has(t.id)}
                          onChange={() => toggleSelect(t.id)}
                          className="w-4 h-4 rounded border-zinc-300 dark:border-white/20 text-flame-600 focus:ring-flame-600 focus:ring-offset-0 cursor-pointer"
                        />
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-zinc-900 dark:text-white">{holderName(t)}</div>
                        <div className="text-xs text-zinc-500">{holderEmail(t) || "N/A"}</div>
                        {t.transfer && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-gold-600 dark:text-gold-400">
                            <ArrowRightLeft className="w-3 h-3" />
                            Transfer {t.transfer.status || "pending"} → {t.transfer.to_name || t.transfer.to_email}
                          </div>
                        )}
                      </td>
                      <td className="p-4 font-mono text-xs text-zinc-500">
                        {t.order?.order_number || "—"}
                      </td>
                      <td className="p-4">
                        <div className="font-medium text-zinc-800 dark:text-zinc-200">{purchaserName(t)}</div>
                        <div className="text-xs text-zinc-500">{purchaserEmail(t)}</div>
                      </td>
                      <td className="p-4 font-medium text-zinc-800 dark:text-zinc-200">{t.events?.title || "N/A"}</td>
                      <td className="p-4 font-mono text-xs text-zinc-500">{t.ticket_ref || t.unique_code || "—"}</td>
                      <td className="p-4">
                        <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-white/10 text-xs text-zinc-700 dark:text-zinc-300 border border-black/5 dark:border-white/5">
                          {t.ticket_type?.name || "GA"}
                        </span>
                      </td>
                      <td className="p-4 text-xs text-zinc-500 max-w-[14rem]">
                        {regSummary ? <span className="line-clamp-2" title={regSummary}>{regSummary}</span> : "—"}
                      </td>
                      <td className="p-4 font-semibold text-zinc-900 dark:text-white">₦{Number(t.price_paid || 0).toLocaleString()}</td>
                      <td className="p-4">
                        {t.scanned_at ? (
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-bamboo-500/10 text-bamboo-600 dark:text-bamboo-400 border border-bamboo-500/20" title={new Date(t.scanned_at).toLocaleString()}>
                            Checked in
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-400 dark:text-zinc-500">Not yet</span>
                        )}
                      </td>
                      <td className="p-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${
                          t.status === 'active' ? 'bg-bamboo-500/10 text-bamboo-600 dark:text-bamboo-400 border-bamboo-500/20' : 'bg-flame-500/10 text-flame-600 dark:text-flame-400 border-flame-500/20'
                        }`}>
                          {t.status || 'active'}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${regBadgeClasses[reg] || regBadgeClasses.approved}`}>
                          {reg}
                        </span>
                      </td>
                      <td className="p-4">
                        {canAct ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => runAction("approve", [t.id])}
                              disabled={busy}
                              className="flex items-center gap-1 px-3 py-1 rounded-full bg-bamboo-600 text-white text-xs font-semibold hover:bg-bamboo-700 transition-colors disabled:opacity-50"
                            >
                              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Approve
                            </button>
                            <button
                              onClick={() => runAction("reject", [t.id])}
                              disabled={busy}
                              className="flex items-center gap-1 px-3 py-1 rounded-full bg-[#FF3D1F]/10 text-flame-600 dark:text-flame-400 border border-flame-500/20 text-xs font-semibold hover:bg-[#FF3D1F]/20 transition-colors disabled:opacity-50"
                            >
                              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />} Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
