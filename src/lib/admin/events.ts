import { adminSupabase } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

export interface EventWithOrganizer {
  id: string;
  title: string;
  slug: string | null;
  description: string | null;
  category: string | null;
  start_date: string;
  end_date: string | null;
  venue_details: {
    name?: string | null;
    address?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  virtual_details: {
    platform?: string | null;
    link?: string | null;
    password?: string | null;
  } | null;
  status: string;
  organizer_id: string;
  max_attendees: number | null;
  capacity_sold: number;
  featured_image: string | null;
  created_at: string;
  updated_at: string;
  requires_approval: boolean;
  enable_waitlist: boolean;
  absorb_fees: boolean;
  allow_flexpay: boolean;
  commission_percent: number | null;
  organizer: {
    id: string;
    full_name: string | null;
    email: string | null;
    vendor_details: {
      business_name?: string | null;
      verified?: boolean | null;
      tax_id?: string | null;
      bio?: string | null;
    } | null;
  };
}

function buildEmailMap(): Promise<Map<string, string>> {
  const admin = adminSupabase();
  const emailById = new Map<string, string>();
  const perPage = 1000;
  let page = 1;
  return new Promise((resolve) => {
    const go = async () => {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error || !data?.users?.length) {
        resolve(emailById);
        return;
      }
      for (const u of data.users) if (u.email) emailById.set(u.id, u.email);
      if (data.users.length < perPage) {
        resolve(emailById);
        return;
      }
      page++;
      if (page > 50) {
        resolve(emailById);
        return;
      }
      go();
    };
    go();
  });
}

export async function getEventsWithOrganizers(): Promise<EventWithOrganizer[]> {
  const admin = adminSupabase();

  const { data: events, error } = await admin
    .from("events")
    .select(`
      *,
      organizer:profiles (
        id,
        full_name,
        vendor_details
      )
    `)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Failed to fetch events:", error.message);
    return [];
  }

  const emailMap = await buildEmailMap();

  return (events ?? []).map((e) => ({
    ...e,
    capacity_sold: e.tickets?.[0]?.count ?? 0,
    organizer: {
      id: e.organizer?.id ?? e.organizer_id,
      full_name: e.organizer?.full_name,
      email: e.organizer?.id ? emailMap.get(e.organizer.id) : null,
      vendor_details: e.organizer?.vendor_details,
    },
  })) as EventWithOrganizer[];
}

export async function getVendorProfilesWithEmails(): Promise<{
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  vendor_details: {
    business_name?: string | null;
    verified?: boolean | null;
    tax_id?: string | null;
    bio?: string | null;
  } | null;
  created_at: string;
}[]> {
  const admin = adminSupabase();

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name, phone, vendor_details, created_at")
    .eq("role", "vendor")
    .order("created_at", { ascending: false });

  if (!profiles) return [];

  const emailMap = await buildEmailMap();

  return profiles.map((p) => ({
    id: p.id,
    full_name: p.full_name,
    email: emailMap.get(p.id) ?? null,
    phone: p.phone,
    vendor_details: p.vendor_details,
    created_at: p.created_at,
  }));
}