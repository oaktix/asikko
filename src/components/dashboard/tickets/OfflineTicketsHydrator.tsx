"use client";

import { useMemo } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Ticket as TicketIcon, Receipt } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import TicketCard from "@/components/dashboard/TicketCard";
import OfflineDataBadge from "@/components/mobile/OfflineDataBadge";
import { useOfflineData } from "@/components/mobile/hooks/useOfflineData";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** A held ticket joined with its event, mirroring the server query shape. */
export interface HeldTicket {
  id?: string;
  unique_code?: string;
  status?: string;
  event_id?: string;
  buyer_id?: string;
  holder_id?: string | null;
  holder_name?: string | null;
  holder_email?: string | null;
  ticket_type?: { name: string };
  qr_code_url?: string;
  /** Offline-cached QR bytes so the QR renders with no network. */
  qr_data_url?: string | null;
  payment_plan_id?: string | null;
  order_id?: string | null;
  created_at?: string;
  events?: {
    id?: string;
    title?: string;
    start_date?: string;
    featured_image?: string;
    slug?: string;
    venue_details?: { name?: string; address?: string };
    has_departures?: boolean | null;
    cancellation_policy?: string | null;
    cancel_until_minutes?: number | null;
    route_origin?: string | null;
    route_destination?: string | null;
  };
  /** Route tickets: the departure this ticket is for. */
  event_departures?: { departs_at?: string; boards_at?: string | null; status?: string } | null;
}

/** The single cache record we store under `tickets:${userId}`. */
interface TicketsRecord extends Record<string, unknown> {
  id: string;
  items: HeldTicket[];
  orders: Record<string, { order_number: string }>;
  pendingByTicket: Record<string, string>;
  /** Latest buyer cancellation request status per ticket. */
  refundByTicket?: Record<string, string>;
}

/** Fetch a `qr_code_url` and inline it as a data URL for offline rendering. */
async function fetchQrDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export default function OfflineTicketsHydrator({
  userId,
  initialRecord,
}: {
  userId: string;
  /** SSR-rendered tickets so the very first paint matches the server. */
  initialRecord: TicketsRecord;
}) {
  const supabase = useMemo(() => createClient(), []);
  const cacheKey = `tickets:${userId}`;

  const { data, fromCache, stale } = useOfflineData<TicketsRecord>(
    "tickets",
    cacheKey,
    async () => {
      const { data: tickets } = await supabase
        .from("tickets")
        .select(
          `*, events:event_id ( id, title, start_date, venue_details, slug, featured_image, has_departures, cancellation_policy, cancel_until_minutes, route_origin, route_destination ), event_departures:departure_id ( departs_at, boards_at, status )`
        )
        .or(`buyer_id.eq.${userId},holder_id.eq.${userId}`)
        .order("created_at", { ascending: false });

      const held: HeldTicket[] = ((tickets ?? []) as any[]).filter((t) => {
        const effectiveHolderId = t.holder_id ?? t.buyer_id;
        return effectiveHolderId === userId;
      });

      // Cache the QR image bytes (data URL) so QR renders fully offline.
      await Promise.all(
        held.map(async (t) => {
          t.qr_data_url = await fetchQrDataUrl(t.qr_code_url);
        })
      );

      const ticketIds = held.map((t) => t.id).filter(Boolean) as string[];
      const pendingByTicket: Record<string, string> = {};
      if (ticketIds.length > 0) {
        const { data: pendingTransfers } = await supabase
          .from("ticket_transfers")
          .select("ticket_id, to_email")
          .in("ticket_id", ticketIds)
          .eq("status", "pending");
        for (const tr of (pendingTransfers ?? []) as any[]) {
          if (tr.ticket_id && !(tr.ticket_id in pendingByTicket)) {
            pendingByTicket[tr.ticket_id] = tr.to_email;
          }
        }
      }

      const refundByTicket: Record<string, string> = {};
      if (ticketIds.length > 0) {
        const { data: refunds } = await supabase
          .from("ticket_refund_requests")
          .select("ticket_id, status, created_at")
          .in("ticket_id", ticketIds)
          .eq("source", "buyer")
          .order("created_at", { ascending: false });
        for (const r of (refunds ?? []) as any[]) {
          if (r.ticket_id && !(r.ticket_id in refundByTicket)) refundByTicket[r.ticket_id] = r.status;
        }
      }

      const orderIds = Array.from(
        new Set(held.map((t) => t.order_id).filter(Boolean) as string[])
      );
      const orders: Record<string, { order_number: string }> = {};
      if (orderIds.length > 0) {
        const { data: orderRows } = await supabase
          .from("orders")
          .select("id, order_number")
          .in("id", orderIds);
        for (const o of (orderRows ?? []) as any[]) {
          if (o.id) orders[o.id] = { order_number: o.order_number };
        }
      }

      return { id: cacheKey, items: held, orders, pendingByTicket, refundByTicket };
    },
    // Tickets/QR must always be readable offline → never expire.
    { ttlMs: 0 }
  );

  const record = data ?? initialRecord;
  const heldTickets = record.items;

  // Group held tickets by their order, preserving newest-first order.
  const { groupsByOrder, looseTickets } = useMemo(() => {
    const groups = new Map<string, HeldTicket[]>();
    const loose: HeldTicket[] = [];
    for (const t of heldTickets) {
      if (t.order_id) {
        const bucket = groups.get(t.order_id);
        if (bucket) bucket.push(t);
        else groups.set(t.order_id, [t]);
      } else {
        loose.push(t);
      }
    }
    return { groupsByOrder: groups, looseTickets: loose };
  }, [heldTickets]);

  const renderTicket = (ticket: HeldTicket) => (
    <TicketCard
      key={ticket.id || ticket.unique_code}
      ticket={ticket}
      currentUserId={userId}
      pendingTransferEmail={
        ticket.id ? record.pendingByTicket[ticket.id] ?? null : null
      }
      refundStatus={ticket.id ? record.refundByTicket?.[ticket.id] ?? null : null}
    />
  );

  if (heldTickets.length === 0) {
    return (
      <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-12 flex flex-col items-center text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
          <TicketIcon className="w-8 h-8 text-zinc-500" />
        </div>
        <div>
          <p className="text-xl font-bold font-heading text-white">No tickets found</p>
          <p className="text-[#8D969E] text-sm max-w-xs mx-auto mt-1">
            You haven&apos;t purchased or received any event passes yet.
          </p>
        </div>
        <Link
          href="/events"
          className="px-7 py-3 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 transition-all mt-4 active:scale-95 shadow-md"
        >
          Browse Events
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <OfflineDataBadge fromCache={fromCache} stale={stale} />
      <div className="space-y-8">
        {Array.from(groupsByOrder.entries()).map(([orderId, orderTickets]) => {
          const order = record.orders[orderId];
          const first = orderTickets[0];
          const eventTitle = first?.events?.title ?? "Event";
          const created = first?.created_at
            ? format(new Date(first.created_at), "d MMM yyyy")
            : "";
          const header = (
            <div className="flex items-center gap-2 text-sm">
              <Receipt className="w-4 h-4 text-flame-500 shrink-0" />
              <span className="font-mono text-xs text-zinc-400">
                {order?.order_number ?? "Order"}
              </span>
              <span className="text-zinc-500">·</span>
              <span className="truncate font-bold">{eventTitle}</span>
              {created && (
                <>
                  <span className="text-zinc-500">·</span>
                  <span className="text-zinc-500">{created}</span>
                </>
              )}
            </div>
          );
          return (
            <section key={orderId} className="space-y-3">
              {order ? (
                <Link
                  href={`/dashboard/orders/${order.order_number}`}
                  className="inline-flex hover:opacity-80 transition-opacity"
                >
                  {header}
                </Link>
              ) : (
                header
              )}
              <div className="grid grid-cols-1 gap-6">
                {orderTickets.map(renderTicket)}
              </div>
            </section>
          );
        })}

        {looseTickets.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm">
              <TicketIcon className="w-4 h-4 text-zinc-500 shrink-0" />
              <span className="font-bold">Other tickets</span>
            </div>
            <div className="grid grid-cols-1 gap-6">
              {looseTickets.map(renderTicket)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
