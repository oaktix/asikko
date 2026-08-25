import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { NextResponse } from "next/server";

/**
 * GET /api/admin/orders/search?q=...
 *
 * Admin / support order + ticket lookup. Searches across:
 *   - order number             (orders.order_number)
 *   - payment reference        (orders.reference, tickets.reference if present)
 *   - ticket ref / unique code (tickets.ticket_ref, tickets.unique_code)
 *   - purchaser/holder name    (profiles.full_name, tickets.holder_name)
 *   - email                    (auth.users via buildEmailMap, tickets.holder_email)
 *
 * Uses the service-role client (bypasses RLS) but ONLY after confirming the
 * caller is an admin/super_admin via their authoritative profiles.role. Never
 * trusts client-settable user_metadata.
 */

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

export async function GET(req: Request) {
  try {
    // ── 1. Auth + authoritative role gate ────────────────────────────────────
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const role = profile?.role;
    if (role !== "admin" && role !== "super_admin") {
      return NextResponse.json({ error: "Access Denied" }, { status: 403 });
    }

    // ── 2. Parse query ───────────────────────────────────────────────────────
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    if (q.length < 2) {
      return NextResponse.json({ orders: [], tickets: [] });
    }
    // Escape PostgREST `or`/`ilike` wildcards and the comma/paren separators so a
    // crafted query can't break out of the filter expression.
    const safe = q.replace(/[%,()*]/g, " ").trim();
    if (!safe) {
      return NextResponse.json({ orders: [], tickets: [] });
    }
    const like = `%${safe}%`;
    const LIMIT = 50;

    const admin = adminSupabase();

    // ── 3. Find matching profiles (for purchaser/holder name + email) ────────
    // profiles has NO email column — merge emails from auth.users so a search
    // by email still resolves to the right profile ids.
    const [{ data: matchedProfiles }, emailById] = await Promise.all([
      admin
        .from("profiles")
        .select("id, full_name")
        .ilike("full_name", like)
        .limit(200),
      buildEmailMap(),
    ]);
    const profileIds = new Set<string>(
      (matchedProfiles ?? []).map((p) => p.id as string),
    );
    for (const [uid, mail] of emailById) {
      if (mail.toLowerCase().includes(safe.toLowerCase())) profileIds.add(uid);
    }
    const profileIdList = Array.from(profileIds);

    // ── 4. Orders: by order_number, reference, or matched purchaser ──────────
    const orderFilters = [
      `order_number.ilike.${like}`,
      `reference.ilike.${like}`,
    ];
    if (profileIdList.length > 0) {
      orderFilters.push(`purchaser_id.in.(${profileIdList.join(",")})`);
    }

    const { data: orderRows, error: orderErr } = await admin
      .from("orders")
      .select(
        `id, order_number, status, settlement_status, total, quantity, reference, created_at, event_id, purchaser_id,
         event:event_id ( title ),
         purchaser:purchaser_id ( full_name )`
      )
      .or(orderFilters.join(","))
      .order("created_at", { ascending: false })
      .limit(LIMIT);

    if (orderErr) console.error("admin order search (orders) failed:", orderErr.message);

    const orders: OrderResult[] = (orderRows ?? []).map((o: Record<string, unknown>) => {
      const ev = (o.event as { title?: string } | null) || null;
      const pu = (o.purchaser as { full_name?: string } | null) || null;
      const purchaserId = o.purchaser_id as string | null;
      return {
        id: o.id as string,
        order_number: (o.order_number as string) ?? null,
        status: (o.status as string) ?? null,
        settlement_status: (o.settlement_status as string) ?? null,
        total: (o.total as number) ?? null,
        quantity: (o.quantity as number) ?? null,
        reference: (o.reference as string) ?? null,
        created_at: (o.created_at as string) ?? null,
        event_id: (o.event_id as string) ?? null,
        event_title: ev?.title ?? null,
        purchaser_name: pu?.full_name ?? null,
        purchaser_email: (purchaserId && emailById.get(purchaserId)) || null,
      };
    });

    // ── 5. Tickets: by ticket_ref, unique_code, holder name/email, or holder_id
    const ticketFilters = [
      `ticket_ref.ilike.${like}`,
      `unique_code.ilike.${like}`,
      `holder_name.ilike.${like}`,
      `holder_email.ilike.${like}`,
    ];
    if (profileIdList.length > 0) {
      ticketFilters.push(`holder_id.in.(${profileIdList.join(",")})`);
    }

    const { data: ticketRows, error: ticketErr } = await admin
      .from("tickets")
      .select(
        `id, ticket_ref, unique_code, status, scanned_at, order_id, event_id, holder_name, holder_email,
         event:event_id ( title ),
         order:order_id ( order_number )`
      )
      .or(ticketFilters.join(","))
      .order("created_at", { ascending: false })
      .limit(LIMIT);

    if (ticketErr) console.error("admin order search (tickets) failed:", ticketErr.message);

    const tickets: TicketResult[] = (ticketRows ?? []).map((t: Record<string, unknown>) => {
      const ev = (t.event as { title?: string } | null) || null;
      const ord = (t.order as { order_number?: string } | null) || null;
      return {
        id: t.id as string,
        ticket_ref: (t.ticket_ref as string) ?? null,
        unique_code: (t.unique_code as string) ?? null,
        status: (t.status as string) ?? null,
        scanned_at: (t.scanned_at as string) ?? null,
        order_id: (t.order_id as string) ?? null,
        order_number: ord?.order_number ?? null,
        event_id: (t.event_id as string) ?? null,
        event_title: ev?.title ?? null,
        holder_name: (t.holder_name as string) ?? null,
        holder_email: (t.holder_email as string) ?? null,
      };
    });

    return NextResponse.json({ orders, tickets });
  } catch (err) {
    console.error("admin order search threw:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
