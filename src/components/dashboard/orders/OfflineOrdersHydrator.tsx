"use client";

import { useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import { Receipt, ChevronRight, Ticket as TicketIcon, WifiOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import OfflineDataBadge from "@/components/mobile/OfflineDataBadge";
import { useOfflineData } from "@/components/mobile/hooks/useOfflineData";
import { useNetworkStatus } from "@/components/mobile/hooks/useNetworkStatus";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface OrderRow {
  id: string;
  order_number: string;
  status?: string;
  total?: number;
  quantity?: number;
  payment_plan_id?: string | null;
  created_at?: string;
  event?: {
    id?: string;
    title?: string;
    start_date?: string;
    featured_image?: string;
  } | null;
}

interface OrdersRecord extends Record<string, unknown> {
  id: string;
  items: OrderRow[];
}

function statusBadgeClasses(status?: string): string {
  switch (status) {
    case "paid":
      return "bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/20";
    case "pending":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
    case "refunded":
    case "partially_refunded":
      return "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20";
    case "failed":
      return "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20";
    default:
      return "bg-zinc-500/10 text-zinc-500 border-zinc-500/20";
  }
}

function statusLabel(status?: string): string {
  if (!status) return "Unknown";
  return status
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export default function OfflineOrdersHydrator({
  userId,
  initialRecord,
}: {
  userId: string;
  initialRecord: OrdersRecord;
}) {
  const supabase = useMemo(() => createClient(), []);
  const cacheKey = `orders:${userId}`;
  const net = useNetworkStatus();
  const offline = net === "offline" || net === "waiting";

  const { data, fromCache, stale } = useOfflineData<OrdersRecord>(
    "orders",
    cacheKey,
    async () => {
      const { data: orders } = await supabase
        .from("orders")
        .select(
          `id, order_number, status, total, quantity, payment_plan_id, created_at,
           events:event_id ( id, title, start_date, featured_image )`
        )
        .eq("purchaser_id", userId)
        .order("created_at", { ascending: false });

      const items: OrderRow[] = ((orders ?? []) as any[]).map((o) => ({
        id: o.id,
        order_number: o.order_number,
        status: o.status,
        total: o.total,
        quantity: o.quantity,
        payment_plan_id: o.payment_plan_id,
        created_at: o.created_at,
        event: Array.isArray(o.events) ? o.events[0] ?? null : o.events ?? null,
      }));

      return { id: cacheKey, items };
    }
  );

  const orderList = (data ?? initialRecord).items;

  if (orderList.length === 0) {
    return (
      <div className="glass-card p-12 flex flex-col items-center text-center space-y-4 border-dashed border-white/5 bg-transparent">
        <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center">
          <Receipt className="w-8 h-8 text-zinc-600" />
        </div>
        <div>
          <p className="text-lg font-bold">No orders yet</p>
          <p className="text-zinc-500 text-sm max-w-xs mx-auto mt-1">
            Once you purchase tickets, your orders and receipts will show up here.
          </p>
        </div>
        {offline ? (
          <span className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-zinc-500/10 text-zinc-500 font-bold text-sm mt-4">
            <WifiOff className="w-4 h-4" /> Connect to the internet to buy tickets
          </span>
        ) : (
          <Link
            href="/events"
            className="px-6 py-3 rounded-xl bg-white text-black font-bold hover:bg-zinc-200 transition-colors mt-4"
          >
            Browse Events
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <OfflineDataBadge fromCache={fromCache} stale={stale} />
      {offline && (
        <div className="flex items-center gap-2 rounded-xl border border-zinc-500/20 bg-zinc-500/[0.06] px-4 py-3 text-sm text-zinc-500">
          <WifiOff className="w-4 h-4 shrink-0" />
          You&apos;re offline — this is your last-synced order history. Buying or
          paying for tickets needs an internet connection.
        </div>
      )}
      <div className="grid grid-cols-1 gap-4">
        {orderList.map((order) => {
          const event = order.event;
          const ticketCount = order.quantity ?? 0;
          return (
            <Link
              key={order.id}
              href={`/dashboard/orders/${order.order_number}`}
              className="group glass-card flex items-center gap-4 p-4 hover:border-indigo-500/30 transition-colors"
            >
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-zinc-800">
                {event?.featured_image ? (
                  <Image
                    src={event.featured_image}
                    alt={event?.title ?? "Event"}
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <TicketIcon className="w-6 h-6 text-zinc-600" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-xs text-zinc-400">
                    {order.order_number}
                  </p>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusBadgeClasses(
                      order.status
                    )}`}
                  >
                    {statusLabel(order.status)}
                  </span>
                  {order.payment_plan_id && (
                    <span className="inline-flex items-center rounded-full border border-orange-500/20 bg-orange-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-500">
                      FlexPay
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate font-bold">{event?.title ?? "Event"}</p>
                <p className="text-xs text-zinc-500">
                  {order.created_at
                    ? format(new Date(order.created_at), "d MMM yyyy, h:mm a")
                    : ""}
                  {" · "}
                  {ticketCount} {ticketCount === 1 ? "ticket" : "tickets"}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1">
                <p className="font-bold">
                  ₦{Number(order.total ?? 0).toLocaleString()}
                </p>
                <ChevronRight className="w-5 h-5 text-zinc-500 group-hover:text-indigo-500 transition-colors" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
