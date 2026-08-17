import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { format } from "date-fns";
import {
  Receipt,
  ArrowLeft,
  Calendar,
  QrCode,
  Ticket as TicketIcon,
} from "lucide-react";
import AddToCalendar from "@/components/calendar/AddToCalendar";

export const dynamic = "force-dynamic";

type OrderStatus =
  | "pending"
  | "paid"
  | "failed"
  | "refunded"
  | "partially_refunded";

function statusBadgeClasses(status?: string): string {
  switch (status) {
    case "paid":
    case "issued":
    case "valid":
      return "bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/20";
    case "pending":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
    case "refunded":
    case "partially_refunded":
      return "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20";
    case "failed":
    case "cancelled":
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

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/dashboard/orders/${orderNumber}`);
  }

  // RLS already restricts to the purchaser's own rows; the explicit
  // purchaser_id filter guarantees a 404 (not someone else's order) on mismatch.
  const { data: order, error } = await supabase
    .from("orders")
    .select(
      `
      id,
      order_number,
      status,
      settlement_status,
      subtotal,
      discount_amount,
      platform_fee,
      total,
      quantity,
      coupon_code,
      payment_plan_id,
      reference,
      created_at,
      events:event_id (
        id,
        title,
        start_date,
        end_date,
        featured_image,
        slug,
        venue_details,
        location
      )
    `
    )
    .eq("order_number", orderNumber)
    .eq("purchaser_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Error fetching order:", error);
  }

  if (!order) {
    notFound();
  }

  const event = Array.isArray(order.events) ? order.events[0] : order.events;

  const { data: tickets } = await supabase
    .from("tickets")
    .select(
      `
      id,
      ticket_ref,
      unique_code,
      ticket_type,
      holder_name,
      holder_email,
      status,
      qr_code_url
    `
    )
    .eq("order_id", order.id)
    .order("created_at", { ascending: true });

  const ticketList = tickets ?? [];

  const subtotal = Number(order.subtotal ?? 0);
  const discount = Number(order.discount_amount ?? 0);
  const platformFee = Number(order.platform_fee ?? 0);
  const total = Number(order.total ?? 0);

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-12 print:max-w-none">
      <Link
        href="/dashboard/orders"
        className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-indigo-500 transition-colors print:hidden"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to orders
      </Link>

      <div className="glass-card overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/5 p-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-600/10 flex items-center justify-center">
              <Receipt className="w-5 h-5 text-indigo-500" />
            </div>
            <div>
              <h1 className="font-heading text-xl font-bold">Order receipt</h1>
              <p className="font-mono text-xs text-zinc-400">
                {order.order_number}
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold uppercase tracking-wide ${statusBadgeClasses(
              order.status as OrderStatus
            )}`}
          >
            {statusLabel(order.status)}
          </span>
        </div>

        {/* Event summary */}
        <div className="flex items-center gap-4 p-6">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-zinc-800">
            {event?.featured_image ? (
              <Image
                src={event.featured_image}
                alt={event?.title ?? "Event"}
                fill
                sizes="80px"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <TicketIcon className="w-7 h-7 text-zinc-600" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">
              {event?.title ?? "Event"}
            </p>
            {event?.start_date && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-500">
                <Calendar className="w-4 h-4" />
                {format(new Date(event.start_date), "EEE, d MMM yyyy · h:mm a")}
              </p>
            )}
            <p className="mt-0.5 text-xs text-zinc-500">
              Purchased{" "}
              {order.created_at
                ? format(new Date(order.created_at), "d MMM yyyy, h:mm a")
                : ""}
            </p>
          </div>
        </div>

        {/* Add to Calendar — only for issued tickets with a scheduled date. */}
        {event?.start_date && ticketList.length > 0 && (
          <div className="px-6 pb-4 print:hidden">
            <AddToCalendar
              uid={(ticketList[0]?.ticket_ref as string) ?? order.order_number}
              title={event.title ?? "Asikko Event"}
              start={event.start_date as string}
              end={(event as { end_date?: string }).end_date ?? null}
              location={
                ((event as { venue_details?: { name?: string } }).venue_details?.name) ??
                ((event as { location?: string }).location) ??
                null
              }
              url={event.slug ? `/events/${event.slug}` : null}
              description={`Your Asikko order ${order.order_number}`}
              icsHref={
                ticketList[0]?.ticket_ref
                  ? `/api/calendar/${encodeURIComponent(ticketList[0].ticket_ref as string)}`
                  : null
              }
              variant="dark"
            />
          </div>
        )}

        {/* Payment + settlement */}
        <div className="border-t border-white/5 px-6 py-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500">Payment:</span>
            <span className="font-medium">{statusLabel(order.status)}</span>
            {order.payment_plan_id && (
              <span className="inline-flex items-center rounded-full border border-orange-500/20 bg-orange-500/10 px-2 py-0.5 font-bold uppercase tracking-wide text-orange-500">
                FlexPay installments
              </span>
            )}
            {order.settlement_status && (
              <span className="ml-auto text-zinc-500">
                Settlement:{" "}
                <span className="font-medium text-zinc-400">
                  {statusLabel(order.settlement_status)}
                </span>
              </span>
            )}
          </div>
          {order.payment_plan_id && (
            <p className="mt-2 text-xs text-zinc-500">
              This order is paid in installments via Asikko FlexPay. Tickets are
              issued once the plan is fully paid.
            </p>
          )}
        </div>

        {/* Money summary */}
        <div className="border-t border-white/5 px-6 py-5">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-zinc-500">
            Summary
          </h2>
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-zinc-500">Subtotal</dt>
              <dd>₦{subtotal.toLocaleString()}</dd>
            </div>
            {discount > 0 && (
              <div className="flex items-center justify-between">
                <dt className="text-zinc-500">
                  Discount
                  {order.coupon_code ? (
                    <span className="ml-1.5 rounded bg-green-500/10 px-1.5 py-0.5 font-mono text-[10px] text-green-500">
                      {order.coupon_code}
                    </span>
                  ) : null}
                </dt>
                <dd className="text-green-500">
                  -₦{discount.toLocaleString()}
                </dd>
              </div>
            )}
            {platformFee > 0 && (
              <div className="flex items-center justify-between">
                <dt className="text-zinc-500">Service fee</dt>
                <dd>₦{platformFee.toLocaleString()}</dd>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-3 text-base font-bold">
              <dt>Total</dt>
              <dd>₦{total.toLocaleString()}</dd>
            </div>
          </dl>
          {order.reference && (
            <p className="mt-3 font-mono text-[10px] text-zinc-600">
              Ref: {order.reference}
            </p>
          )}
        </div>
      </div>

      {/* Tickets in this order */}
      <div className="glass-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/5 px-6 py-4">
          <h2 className="font-heading font-bold">
            Tickets{" "}
            <span className="text-zinc-500">({ticketList.length})</span>
          </h2>
          <Link
            href="/dashboard/tickets"
            className="text-xs font-bold text-indigo-500 hover:text-indigo-400 transition-colors print:hidden"
          >
            View passes
          </Link>
        </div>

        {ticketList.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-zinc-500">
            {order.payment_plan_id
              ? "Tickets will be issued once your FlexPay plan is fully paid."
              : "No tickets are associated with this order yet."}
          </div>
        ) : (
          <ul className="divide-y divide-white/5">
            {ticketList.map((ticket) => {
              const type = (ticket.ticket_type ?? {}) as { name?: string };
              return (
                <li
                  key={ticket.id || ticket.unique_code}
                  className="flex items-center gap-3 px-6 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs text-zinc-400">
                        {ticket.ticket_ref ?? ticket.unique_code}
                      </p>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusBadgeClasses(
                          ticket.status
                        )}`}
                      >
                        {statusLabel(ticket.status)}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-bold">
                      {type.name ?? "General Admission"}
                    </p>
                    <p className="truncate text-xs text-zinc-500">
                      {ticket.holder_name || "Ticket holder"}
                      {ticket.holder_email ? ` · ${ticket.holder_email}` : ""}
                    </p>
                  </div>
                  <Link
                    href="/dashboard/tickets"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-xs font-bold text-zinc-300 hover:border-indigo-500/30 hover:text-indigo-400 transition-colors print:hidden"
                  >
                    <QrCode className="w-4 h-4" />
                    QR
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
