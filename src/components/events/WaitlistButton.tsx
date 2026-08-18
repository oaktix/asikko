"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, BellOff, CheckCircle2 } from "lucide-react";
import Button from "@/components/ui/Button";

interface WaitlistEntry {
  id: string;
  ticket_type: string;
  position: number;
  notified_at: string | null;
  claimed_at: string | null;
}

export default function WaitlistButton({
  eventId,
  eventSlug,
  enableWaitlist,
  soldOut,
  loggedIn,
}: {
  eventId: string;
  eventSlug: string;
  enableWaitlist: boolean;
  soldOut: boolean;
  loggedIn: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [entries, setEntries] = useState<WaitlistEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  const [ticketType, setTicketType] = useState("General");

  const load = useCallback(async () => {
    if (!loggedIn) return;
    try {
      const res = await fetch(`/api/waitlist/${eventId}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setEntries(json.entries ?? []);
        if (json.entries?.[0]?.ticket_type) setTicketType(json.entries[0].ticket_type);
      }
    } catch {
      /* non-fatal */
    }
  }, [eventId, loggedIn]);

  useEffect(() => {
    load();
  }, [load]);

  // Handle ?waitlist=claim&token=... from the notification email.
  useEffect(() => {
    const token = searchParams.get("token");
    if (searchParams.get("waitlist") !== "claim" || !token) return;
    (async () => {
      try {
        const res = await fetch(`/api/waitlist/${eventId}/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          setClaimMsg("You claimed your spot — tickets are reserved for you. Complete checkout now!");
        } else {
          setClaimMsg(json.error || "Could not claim spot");
        }
      } catch {
        setClaimMsg("Could not claim spot");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, searchParams]);

  const joined = useMemo(() => (entries ?? []).length > 0, [entries]);
  const position = entries?.[0]?.position ?? null;

  if (!enableWaitlist || !soldOut) return null;

  const join = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/waitlist/${eventId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_type: ticketType }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        await load();
        router.refresh();
      } else {
        setClaimMsg(json.error || "Could not join waitlist");
      }
    } catch {
      setClaimMsg("Could not join waitlist");
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    try {
      await fetch(`/api/waitlist/${eventId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_type: ticketType }),
      });
      setEntries(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {claimMsg && (
        <div className="flex items-start gap-2 p-3 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          {claimMsg}
        </div>
      )}

      {joined ? (
        <div className="p-4 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 text-center space-y-2">
          <p className="text-sm font-bold text-indigo-700 dark:text-indigo-300">
            You&apos;re #{position} in line for {ticketType}
          </p>
          <p className="text-xs text-indigo-600/70 dark:text-indigo-400/70">
            We&apos;ll email you the moment a ticket opens up.
          </p>
          <Button variant="ghost" size="sm" onClick={leave} loading={busy}>
            <BellOff className="w-4 h-4" /> Leave waitlist
          </Button>
        </div>
      ) : (
        <Button onClick={join} loading={busy} className="w-full" size="lg">
          <Bell className="w-5 h-5" /> Join Waitlist
        </Button>
      )}
    </div>
  );
}