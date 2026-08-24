"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Users, PlusCircle, Trash2, Mail, Loader2, Calendar } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

interface OrgEvent {
  id: string;
  title: string;
}

interface StaffScanner {
  id: string;
  staff_id: string;
  event_id: string;
  full_name: string | null;
  email: string | null;
  event_title: string | null;
}

export default function TeamAccessPage() {
  const supabaseRef = useRef(createClient());
  const supabase = supabaseRef.current;
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [events, setEvents] = useState<OrgEvent[]>([]);
  const [scanners, setScanners] = useState<StaffScanner[]>([]);
  const [email, setEmail] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMsg(null);

      // 1. Fetch organizer's events
      const { data: eventsData, error: eventsError } = await supabase
        .from("events")
        .select("id, title")
        .eq("organizer_id", user.id);

      if (eventsError) throw eventsError;
      setEvents(eventsData || []);
      if (eventsData && eventsData.length > 0) {
        setSelectedEventId(eventsData[0].id);
      }

      // 2. Fetch scanner staff via the server route — it resolves staff emails
      // from auth.users (profiles has no email column) with the service role.
      const eventIds = eventsData?.map((e) => e.id) || [];
      if (eventIds.length > 0) {
        const res = await fetch("/api/organizer/team");
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Failed to load scanner staff.");
        }
        const data = await res.json();
        setScanners((data.scanners as StaffScanner[]) || []);
      } else {
        setScanners([]);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load team data.";
      console.error("Error loading team access details:", err);
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchData]);

  async function handleAddStaff(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim() || !selectedEventId) return;

    setActionLoading(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Unauthorized session.");

      // Server route resolves the account by email via auth.users, guards
      // duplicates/ownership, inserts the scanner, and upgrades user→staff.
      const res = await fetch("/api/organizer/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), eventId: selectedEventId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to add staff member.");

      setSuccessMsg("Staff member added successfully!");
      setEmail("");
      fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to add staff member.";
      setErrorMsg(message);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleRemoveStaff(scannerId: string) {
    if (
      !confirm(
        "Are you sure you want to remove this staff member? They will no longer be able to scan tickets for this event."
      )
    )
      return;

    setActionLoading(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/organizer/team", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scannerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to remove staff member.");
      setSuccessMsg("Staff member removed successfully.");
      fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to remove staff member.";
      setErrorMsg(message);
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2">
            <Users className="w-8 h-8 text-[#FF3D1F]" /> Team Access
          </h1>
          <p className="text-zinc-500">
            Authorize staff members to scan tickets and manage guests at your event gates.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="bg-bamboo-50 border border-bamboo-200 rounded-xl p-4 text-sm text-bamboo-700 font-semibold shadow-sm">
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div className="bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 rounded-xl p-4 text-sm text-[#FF3D1F] font-semibold shadow-sm">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Side: Add Staff Form */}
        <div className="lg:col-span-1">
          <div className="glass-card p-6 bg-white border border-[#FF3D1F] shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#FF3D1F]/10 flex items-center justify-center text-[#FF3D1F] border border-[#FF3D1F]/20">
                <PlusCircle className="w-6 h-6" />
              </div>
              <div>
                <p className="font-bold text-sm">Add Scanner Staff</p>
                <p className="text-xs text-zinc-500">Grant ticket scan permission</p>
              </div>
            </div>

            {events.length === 0 && !loading ? (
              <div className="p-4 text-center border border-dashed border-zinc-200 rounded-xl bg-zinc-50/50">
                <p className="text-xs text-zinc-500 font-semibold">
                  You need to create an event first before adding scanning staff.
                </p>
                <Link
                  href="/organizer/events/new"
                  className="text-xs text-[#FF3D1F] font-bold hover:underline block mt-2"
                >
                  Create an Event
                </Link>
              </div>
            ) : (
              <form onSubmit={handleAddStaff} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="staffEmail" className="text-xs font-bold text-zinc-600">
                    Staff Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 w-4 h-4" />
                    <input
                      id="staffEmail"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="staff@example.com"
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-zinc-200 text-sm outline-none font-medium focus:border-[#FF3D1F] transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="targetEvent" className="text-xs font-bold text-zinc-600">
                    Select Event
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 w-4 h-4" />
                    <select
                      id="targetEvent"
                      value={selectedEventId}
                      onChange={(e) => setSelectedEventId(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-zinc-200 text-sm outline-none bg-white font-medium text-zinc-700 focus:border-[#FF3D1F] transition-colors"
                    >
                      {events.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={actionLoading || !email.trim()}
                  className="w-full py-2.5 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-[#FF3D1F]/10 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {actionLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    "Authorize Staff"
                  )}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right Side: Authorized Staff List */}
        <div className="lg:col-span-2 space-y-6">
          <h2 className="text-xl font-bold font-heading">Authorized Scanner Staff</h2>

          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 text-[#FF3D1F] animate-spin" />
            </div>
          ) : scanners.length === 0 ? (
            <div className="glass-card p-12 text-center bg-white border border-[#FF3D1F] shadow-sm">
              <Users className="w-12 h-12 text-zinc-300 mx-auto mb-4" />
              <p className="font-bold text-zinc-700">No scanner staff authorized yet</p>
              <p className="text-zinc-500 text-sm mt-1">
                Authorized staff members will appear here. They can log in to check in guests.
              </p>
            </div>
          ) : (
            <div className="glass-card overflow-hidden bg-white border border-[#FF3D1F] shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#FF3D1F] bg-zinc-50/50">
                      <th className="p-4 font-bold text-zinc-600">Staff Member</th>
                      <th className="p-4 font-bold text-zinc-600">Authorized Event</th>
                      <th className="p-4 font-bold text-zinc-600 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#FF3D1F]">
                    {scanners.map((scanner) => (
                      <tr key={scanner.id} className="hover:bg-zinc-50/50 transition-colors">
                        <td className="p-4">
                          <p className="font-bold text-zinc-800">
                            {scanner.full_name || "ASIKKO User"}
                          </p>
                          <p className="text-xs text-zinc-400">
                            {scanner.email || "No email"}
                          </p>
                        </td>
                        <td className="p-4 text-zinc-700 font-semibold">
                          {scanner.event_title || "Unknown Event"}
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => handleRemoveStaff(scanner.id)}
                            disabled={actionLoading}
                            className="p-2 text-zinc-400 hover:text-[#FF3D1F] hover:bg-[#FF3D1F]/10 rounded-lg transition-all disabled:opacity-40"
                            title="Revoke access"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
