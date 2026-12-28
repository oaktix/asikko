"use client";

import { useState, useEffect } from "react";
import { Search, Calendar, MapPin, Trash2, ShieldAlert, CheckCircle2, AlertCircle, RefreshCw, Eye, Pencil, Percent } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { EventItem } from "@/lib/admin/events";
import { fetchAdminList } from "@/lib/admin/refresh";

interface EventManagementProps {
  initialEvents: EventItem[];
}

export default function EventManagementList({ initialEvents }: EventManagementProps) {
  const [events, setEvents] = useState<EventItem[]>(initialEvents);
  const [search, setSearch] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Per-event commission editor: { eventId, rawInput } while the overlay is open.
  const [editingCommission, setEditingCommission] = useState<{ id: string; value: string } | null>(null);
  const [commissionBusy, setCommissionBusy] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    const channel = supabase
      .channel("events-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "events" },
        async () => {
          // Re-query server-side with the service role so the realtime
          // refresh is not gated on the anon-client's RLS evaluation.
          const data = await fetchAdminList("events");
          setEvents(data as unknown as EventItem[]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const filteredEvents = events.filter((e) => {
    const title = e.title?.toLowerCase() || "";
    const organizerName = e.organizer?.full_name?.toLowerCase() || "";
    const bizName = e.organizer?.vendor_details?.business_name?.toLowerCase() || "";
    const term = search.toLowerCase();
    return title.includes(term) || organizerName.includes(term) || bizName.includes(term);
  });

  const handleUpdateStatus = async (eventId: string, newStatus: string) => {
    setLoadingId(eventId);
    setError(null);

    try {
      const response = await fetch("/api/admin/events/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, status: newStatus }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to update event status");

      setEvents((prev) =>
        prev.map((e) => (e.id === eventId ? { ...e, status: newStatus as EventItem['status'] } : e))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error updating event");
    } finally {
      setLoadingId(null);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!confirm("Are you absolutely sure you want to permanently delete this event? This action is irreversible and will delete all associated tickets.")) {
      return;
    }

    setLoadingId(eventId);
    setError(null);

    try {
      const response = await fetch("/api/admin/events/status", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId }),
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Failed to delete event");

      setEvents((prev) => prev.filter((e) => e.id !== eventId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error deleting event");
    } finally {
      setLoadingId(null);
    }
  };

  const total = events.length;
  const publishedCount = events.filter((e) => e.status === "published").length;
  const draftCount = events.filter((e) => e.status === "draft").length;
  const otherCount = total - publishedCount - draftCount;

  /**
   * Persist a per-event commission override. Empty input clears the override
   * (null) so the event falls back to the global platform_markup percentage.
   */
  const handleSaveCommission = async () => {
    if (!editingCommission) return;
    const raw = editingCommission.value.trim();

    let payload: number | null;
    if (raw === "") {
      payload = null; // clear override → use global default
    } else {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        setError("Commission must be a number between 0 and 100 (leave blank to use the platform default).");
        return;
      }
      payload = Number(parsed.toFixed(2));
    }

    setCommissionBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/events/commission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: editingCommission.id, commissionPercent: payload }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Failed to update commission");

      setEvents((prev) =>
        prev.map((e) => (e.id === editingCommission.id ? { ...e, commission_percent: payload } : e))
      );
      setEditingCommission(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error updating commission");
    } finally {
      setCommissionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-[#FF3D1F]/10 border border-flame-500/20 text-flame-400 p-4 rounded-xl text-sm flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Grid of Key Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="glass-card p-5 bg-zinc-900/40 border border-zinc-800 rounded-2xl flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-zinc-400 uppercase font-bold tracking-wider">Total Events</p>
            <p className="text-3xl font-bold font-heading text-white">{total}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-flame-500/10 border border-flame-500/20 flex items-center justify-center text-flame-400">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-5 bg-zinc-900/40 border border-zinc-800 rounded-2xl flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-zinc-400 uppercase font-bold tracking-wider">Live & Active</p>
            <p className="text-3xl font-bold font-heading text-bamboo-400">{publishedCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-bamboo-500/10 border border-bamboo-500/20 flex items-center justify-center text-bamboo-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-5 bg-zinc-900/40 border border-zinc-800 rounded-2xl flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-zinc-400 uppercase font-bold tracking-wider">Draft Creations</p>
            <p className="text-3xl font-bold font-heading text-zinc-400">{draftCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-5 bg-zinc-900/40 border border-zinc-800 rounded-2xl flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs text-zinc-400 uppercase font-bold tracking-wider">Ended / Cancelled</p>
            <p className="text-3xl font-bold font-heading text-gold-500">{otherCount}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-gold-500/10 border border-gold-500/20 flex items-center justify-center text-gold-500">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filtering Header & Search */}
      <div className="flex flex-col sm:flex-row items-center gap-4 justify-between bg-zinc-900/20 border border-zinc-850 p-4 rounded-2xl">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Search events by title or organizer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-black/40 border border-zinc-800 rounded-xl pl-11 pr-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-550 focus:outline-none focus:border-flame-500 focus:ring-1 focus:ring-flame-500 transition-all font-medium"
          />
        </div>
      </div>

      {/* Events Table */}
      <div className="overflow-x-auto rounded-2xl border border-zinc-850 bg-black/20 backdrop-blur-md">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-zinc-850 text-xs font-bold uppercase tracking-wider text-zinc-400 bg-zinc-900/40">
              <th className="px-6 py-4">Event details</th>
              <th className="px-6 py-4">Organizer</th>
              <th className="px-6 py-4">Capacity & Fee Setup</th>
              <th className="px-6 py-4 text-center">Status</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-900 text-sm">
            {filteredEvents.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-zinc-500 font-medium bg-zinc-950/20">
                  No events found matching search criteria.
                </td>
              </tr>
            ) : (
              filteredEvents.map((event) => {
                const orgName = event.organizer?.vendor_details?.business_name || event.organizer?.full_name || "ASIKKO Organizer";
                const orgEmail = event.organizer?.email || "Unknown Email";
                const dateStr = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.start_date));
                const venueName = event.venue_details?.name || "Virtual Location";

                return (
                  <tr key={event.id} className="hover:bg-zinc-900/20 transition-all duration-150">
                    <td className="px-6 py-4 max-w-sm">
                      <div className="flex gap-3 items-center">
                        <div className="w-12 h-12 rounded-lg bg-zinc-800 overflow-hidden relative shrink-0 border border-zinc-700">
                          {event.featured_image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={event.featured_image} alt={event.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-flame-900 to-black flex items-center justify-center text-[10px] text-zinc-500 font-bold">
                              ASIKKO
                            </div>
                          )}
                        </div>
                        <div>
                          {event.slug ? (
                            <Link href={`/events/${event.slug}`} target="_blank" className="font-bold text-zinc-100 text-sm hover:underline hover:text-flame-400 flex items-center gap-1">
                              {event.title} <Eye className="w-3.5 h-3.5 inline text-zinc-500" />
                            </Link>
                          ) : (
                            <span className="font-bold text-zinc-400 text-sm flex items-center gap-1" title="No slug — organiser must re-save this event">
                              {event.title} <Eye className="w-3.5 h-3.5 inline text-zinc-600" />
                            </span>
                          )}
                          <p className="text-xs text-zinc-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 text-zinc-650" /> {venueName}
                          </p>
                          <p className="text-[10px] text-zinc-500 font-medium mt-0.5">{dateStr}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="font-semibold text-zinc-200">{orgName}</p>
                        <p className="text-xs text-zinc-500">{orgEmail}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="space-y-1">
                        <p className="text-xs text-zinc-400 font-semibold">
                          Capacity: <span className="font-bold text-zinc-200">{event.max_attendees ? event.max_attendees.toLocaleString() : "Unlimited"}</span>
                        </p>
                        <div className="text-[10px]">
                          {event.absorb_fees ? (
                            <span className="px-2 py-0.5 rounded bg-bamboo-500/10 border border-bamboo-500/20 text-bamboo-400 font-bold uppercase">
                              Absorbs platform fee
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-flame-500/10 border border-flame-500/20 text-flame-400 font-bold uppercase">
                              Adds fee to ticket
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() =>
                            setEditingCommission({
                              id: event.id,
                              value:
                                event.commission_percent !== null && event.commission_percent !== undefined
                                  ? String(event.commission_percent)
                                  : "",
                            })
                          }
                          disabled={loadingId === event.id}
                          title="Set a manual platform commission for this event"
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                            event.commission_percent !== null && event.commission_percent !== undefined
                              ? "bg-gold-500/15 border border-gold-500/30 text-gold-400 hover:bg-gold-500/25"
                              : "bg-white/5 border border-white/10 text-zinc-400 hover:text-zinc-200 hover:border-white/20"
                          }`}
                        >
                          <Percent className="w-3 h-3" />
                          {event.commission_percent !== null && event.commission_percent !== undefined
                            ? `Commission ${event.commission_percent}% (custom)`
                            : "Commission: default"}
                        </button>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      {event.status === "published" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-bamboo-500/10 border border-bamboo-500/20 text-bamboo-400">
                          Published
                        </span>
                      ) : event.status === "draft" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-zinc-700/30 border border-zinc-700/50 text-zinc-400">
                          Draft
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-gold-500/10 border border-gold-500/20 text-gold-700">
                          {event.status}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2 flex-wrap">
                        {event.status === "draft" ? (
                          <button
                            onClick={() => handleUpdateStatus(event.id, "published")}
                            disabled={loadingId === event.id}
                            className="p-2 rounded bg-flame-600 hover:bg-flame-700 text-white text-xs font-bold transition-all flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                            title="Publish Event"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Publish
                          </button>
                        ) : event.status === "published" ? (
                          <button
                            onClick={() => handleUpdateStatus(event.id, "draft")}
                            disabled={loadingId === event.id}
                            className="p-2 rounded bg-zinc-800 hover:bg-zinc-750 text-zinc-300 text-xs font-bold transition-all flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                            title="Unpublish (Set to Draft)"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Revert to Draft
                          </button>
                        ) : null}

                        {/* Edit — full CRUD for super-admin */}
                        <Link
                          href={`/admin/events/${event.id}/edit`}
                          className="p-2 rounded bg-gold-500/10 hover:bg-gold-500/20 border border-gold-500/20 text-gold-400 hover:text-gold-300 transition-all flex items-center gap-1 text-xs font-bold"
                          title="Edit Event"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </Link>

                        <button
                          onClick={() => handleDeleteEvent(event.id)}
                          disabled={loadingId === event.id}
                          className="p-2 rounded bg-flame-500/10 hover:bg-flame-500/20 border border-flame-500/20 text-flame-400 transition-all disabled:opacity-50 cursor-pointer"
                          title="Delete Event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Per-event commission editor overlay */}
      {editingCommission && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => !commissionBusy && setEditingCommission(null)}
        >
          <div
            className="modal-panel w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-lg bg-gold-500/10 border border-gold-500/20 flex items-center justify-center text-gold-400">
                <Percent className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-zinc-100 text-sm">Set Event Commission</h3>
                <p className="text-[11px] text-zinc-500 line-clamp-1">
                  {events.find((e) => e.id === editingCommission.id)?.title || ""}
                </p>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Commission %
              </span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.01}
                autoFocus
                value={editingCommission.value}
                onChange={(e) =>
                  setEditingCommission({ ...editingCommission, value: e.target.value })
                }
                placeholder="e.g. 7.5"
                className="w-full bg-black/40 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-gold-500 focus:ring-1 focus:ring-gold-500 transition-all font-medium"
              />
            </label>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Leave blank and save to clear the override — the event will use the global
              platform commission from System settings. Zero-Fee Mode (when ON) always wins.
            </p>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                onClick={() => setEditingCommission({ ...editingCommission, value: "" })}
                disabled={commissionBusy}
                className="px-3 py-2 rounded-lg text-xs font-bold text-zinc-400 hover:text-zinc-200 hover:bg-white/5 transition-colors disabled:opacity-50"
              >
                Use default
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setEditingCommission(null)}
                  disabled={commissionBusy}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-zinc-300 hover:bg-white/5 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveCommission}
                  disabled={commissionBusy}
                  className="px-4 py-2 rounded-lg bg-gold-500 hover:bg-gold-400 text-black text-xs font-bold transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  {commissionBusy && (
                    <span className="w-3 h-3 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  )}
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
