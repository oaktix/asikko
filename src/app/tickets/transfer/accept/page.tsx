import Link from "next/link";
import { format } from "date-fns";
import { Calendar, MapPin, Ticket as TicketIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import TransferAcceptActions from "./TransferAcceptActions";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ token?: string }>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-16 bg-black">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <span className="text-2xl font-extrabold tracking-tight">
            <span className="text-[#F5F0E8]">ASI</span>
            <span className="text-[#FF3D1F]">KK</span>
            <span className="text-[#F5F0E8]">O</span>
          </span>
        </div>
        <div className="glass-card p-6 sm:p-8">{children}</div>
      </div>
    </div>
  );
}

export default async function TransferAcceptPage({ searchParams }: PageProps) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <Shell>
        <div className="text-center space-y-3">
          <TicketIcon className="w-10 h-10 text-zinc-600 mx-auto" />
          <h1 className="text-xl font-bold">Invalid transfer link</h1>
          <p className="text-sm text-zinc-400">
            This link is missing its token. Please use the link from your email.
          </p>
          <Link href="/" className="inline-block text-orange-400 font-semibold text-sm hover:underline">
            Back to ASIKKO
          </Link>
        </div>
      </Shell>
    );
  }

  const admin = adminSupabase();
  const { data: transfer } = await admin
    .from("ticket_transfers")
    .select(
      `id, status, to_name, to_email,
       tickets:ticket_id (
         ticket_type,
         events:event_id ( title, start_date, venue_details )
       )`,
    )
    .eq("token", token)
    .maybeSingle();

  if (!transfer) {
    return (
      <Shell>
        <div className="text-center space-y-3">
          <TicketIcon className="w-10 h-10 text-zinc-600 mx-auto" />
          <h1 className="text-xl font-bold">Transfer not found</h1>
          <p className="text-sm text-zinc-400">
            This transfer link is invalid or has expired.
          </p>
          <Link href="/" className="inline-block text-orange-400 font-semibold text-sm hover:underline">
            Back to ASIKKO
          </Link>
        </div>
      </Shell>
    );
  }

  const ticket = Array.isArray(transfer.tickets) ? transfer.tickets[0] : transfer.tickets;
  const event = ticket
    ? Array.isArray(ticket.events)
      ? ticket.events[0]
      : ticket.events
    : null;
  const ticketTypeName = (ticket?.ticket_type as { name?: string } | null)?.name ?? "Ticket";
  const venue = (event?.venue_details as { name?: string } | null)?.name ?? null;
  const startDate = event?.start_date ? new Date(event.start_date) : null;

  // Already resolved? Show a terminal state.
  if (transfer.status !== "pending") {
    const label =
      transfer.status === "accepted"
        ? "This ticket has already been accepted."
        : transfer.status === "declined"
          ? "This transfer was declined."
          : "This transfer was cancelled by the sender.";
    return (
      <Shell>
        <div className="text-center space-y-3">
          <TicketIcon className="w-10 h-10 text-zinc-600 mx-auto" />
          <h1 className="text-xl font-bold">Nothing to do here</h1>
          <p className="text-sm text-zinc-400">{label}</p>
          <Link
            href="/dashboard/tickets"
            className="inline-block text-orange-400 font-semibold text-sm hover:underline"
          >
            View my tickets
          </Link>
        </div>
      </Shell>
    );
  }

  // Session check (for the logged-out hint in the actions component).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <Shell>
      <div className="space-y-6">
        <div className="text-center">
          <div className="w-12 h-12 rounded-xl bg-orange-500/10 flex items-center justify-center mx-auto mb-3">
            <TicketIcon className="w-6 h-6 text-orange-500" />
          </div>
          <h1 className="text-2xl font-bold font-heading">A ticket for you</h1>
          <p className="text-sm text-zinc-400 mt-1">
            {transfer.to_name ? `${transfer.to_name}, someone` : "Someone"} wants to transfer this
            ticket to you.
          </p>
        </div>

        {/* Event summary */}
        <div className="rounded-xl border border-white/10 bg-white/5 p-5 space-y-3">
          <p className="text-xs text-orange-400 font-bold uppercase tracking-widest">
            {ticketTypeName}
          </p>
          <h2 className="text-lg font-bold">{event?.title || "Event"}</h2>
          <div className="flex flex-col gap-2 text-sm text-zinc-400">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-orange-500" />
              <span>{startDate ? format(startDate, "MMM do, yyyy 'at' p") : "Date TBA"}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-orange-500" />
              <span>{venue || "Virtual Event"}</span>
            </div>
          </div>
        </div>

        <TransferAcceptActions
          token={token}
          isLoggedIn={Boolean(user)}
          recipientEmail={transfer.to_email}
        />
      </div>
    </Shell>
  );
}
