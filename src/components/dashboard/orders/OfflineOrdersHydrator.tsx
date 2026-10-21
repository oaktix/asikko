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
      return "bg-DAFB71/10 text-bamboo-600 dark:text-bamboo-400 border-bamboo-500/20";
    case "pending":
      return "bg-gold-500/10 text-gold-600 dark:text-gold-400 border-gold-500/20";
    case "refunded":
    case "partially_refunded":
      return "bg-flame-500/10 text-flame-600 dark:text-flame-400 border-flame-500/20";
    case "failed":
      return "bg-[#FF3D1F]/10 text-flame-600 dark:text-flame-400 border-flame-500/20";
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
      <div className="rounded-[20px] bg-[#16181A] border border-white/10 p-12 flex flex-col items-center text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
          <Receipt className="w-8 h-8 text-zinc-500" />
        </div>
        <div>
          <p className="text-xl font-bold font-heading text-white">No orders yet</p>
          <p className="text-[#8D969E] text-sm max-w-xs mx-auto mt-1">
            Once you purchase tickets, your orders and receipts will show up here.
          </p>
        </div>
        {offline ? (
          <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/5 border border-white/10 text-zinc-400 font-bold text-xs mt-4">
            <WifiOff className="w-4 h-4" /> Connect to the internet to buy tickets
          </span>
        ) : (
          <Link
            href="/events"
            className="px-7 py-3 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 transition-all mt-4 active:scale-95 shadow-md"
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
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-5 py-3 text-xs text-[#8D969E]">
          <WifiOff className="w-4 h-4 shrink-0 text-[#FF3D1F]" />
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
              className="group rounded-[20px] bg-[#16181A] border border-white/10 hover:border-white/25 p-5 flex items-center gap-5 transition-all shadow-sm"
            >
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[14px] bg-black border border-white/10">
                {event?.featured_image ? (
                  <Image
                    src={event.featured_image}
                    alt={event?.title ?? "Event"}
                    fill
                    sizes="64px"
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <TicketIcon className="w-6 h-6 text-zinc-600" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-xs text-[#8D969E]">
                    {order.order_number}
                  </p>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusBadgeClasses(
                      order.status
                    )}`}
                  >
                    {statusLabel(order.status)}
                  </span>
                  {order.payment_plan_id && (
                    <span className="inline-flex items-center rounded-full border border-[#FF3D1F]/30 bg-[#FF3D1F]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FF3D1F]">
                      FlexPay
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate font-bold text-white group-hover:text-[#FF3D1F] transition-colors">{event?.title ?? "Event"}</p>
                <p className="text-xs text-[#8D969E] mt-0.5">
                  {order.created_at
                    ? format(new Date(order.created_at), "d MMM yyyy, h:mm a")
                    : ""}
                  {" · "}
                  {ticketCount} {ticketCount === 1 ? "ticket" : "tickets"}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1">
                <p className="font-black text-white text-base font-heading">
                  ₦{Number(order.total ?? 0).toLocaleString()}
                </p>
                <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white transition-colors" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
