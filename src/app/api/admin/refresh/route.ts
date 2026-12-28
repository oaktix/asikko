import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { EventItem } from "@/lib/admin/events";

/**
 * Admin realtime refresh endpoint.
 *
 * The admin list pages (vendors / events / transactions / professionals) keep a
 * Supabase realtime subscription so the table updates live. On every change they
 * re-query the data — but they were doing it with the browser/anon client, which
 * is subject to RLS. For `transactions` there was no admin RLS policy at all, so
 * the re-query returned zero rows and wiped the entire ledger on any change.
 *
 * This route re-runs the same queries server-side with the service role
 * (bypasses RLS) and returns the authoritative rows. The client keeps using it
 * for realtime refreshes instead of re-querying directly.
 */
export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const role = profile?.role;
  if (role !== "admin" && role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url).searchParams.get("url");
  if (!url) return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });

  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey()
  );

  // Build the email map once so vendor/organizer rows carry real addresses.
  const emailById = new Map<string, string>();
  try {
    let page = 1;
    let hasMore = true;
    while (hasMore && page <= 50) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error || !data?.users?.length) break;
      for (const u of data.users) if (u.email) emailById.set(u.id, u.email);
      hasMore = data.users.length >= 1000;
      page++;
    }
  } catch {
    // Non-fatal — rows just render without an email.
  }

  switch (url) {
    case "vendors": {
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, full_name, phone, vendor_details, created_at")
        .eq("role", "vendor")
        .order("created_at", { ascending: false });
      return NextResponse.json({
        data: (profiles ?? []).map((p) => ({
          id: p.id,
          full_name: p.full_name,
          email: emailById.get(p.id) ?? null,
          phone: p.phone,
          vendor_details: p.vendor_details,
          created_at: p.created_at,
        })),
      });
    }
    case "events": {
      const { data: events, error } = await admin
        .from("events")
        .select(`
          *,
          venue_details,
          organizer:profiles (
            id,
            full_name,
            vendor_details
          )
        `)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({
        data: (events ?? []).map((e) => {
          const organizer = e.organizer as EventItem["organizer"];
          return {
            ...e,
            organizer: organizer
              ? {
                  id: organizer.id,
                  full_name: organizer.full_name,
                  email: emailById.get(organizer.id) ?? null,
                  vendor_details: organizer.vendor_details,
                }
              : null,
          };
        }),
      });
    }
    case "transactions": {
      const { data, error } = await admin
        .from("transactions")
        .select(`
          *,
          buyer:profiles (
            full_name
          ),
          event:events (
            title,
            slug
          )
        `)
        .order("created_at", { ascending: false });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      const enriched = (data ?? []).map((t) => {
        const buyer = t.buyer as { id?: string; full_name?: string } | null;
        return {
          ...t,
          buyer: buyer
            ? {
                full_name: buyer.full_name ?? null,
                email: emailById.get(buyer.id ?? "") ?? null,
              }
            : null,
        };
      });
      return NextResponse.json({ data: enriched });
    }
    case "professionals": {
      const { data, error } = await admin
        .from("professionals")
        .select("*, category:professional_categories(id, name, slug, icon)")
        .order("created_at", { ascending: false });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ data: data ?? [] });
    }
    default:
      return NextResponse.json({ error: `Unknown url: ${url}` }, { status: 400 });
  }
}