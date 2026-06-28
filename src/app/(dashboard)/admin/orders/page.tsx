import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ShieldAlert, Search } from "lucide-react";
import AdminOrderSearch from "@/components/admin/AdminOrderSearch";

export const dynamic = "force-dynamic";

/**
 * Admin / support order + ticket lookup. Gated on the authoritative
 * profiles.role (admin | super_admin). The actual cross-user lookups run via
 * the service-role client inside /api/admin/orders/search, which re-checks the
 * role before bypassing RLS.
 */
export default async function AdminOrdersPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/admin");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  // Authoritative server-side role only — never trust client-settable metadata.
  const userRole = profile?.role;

  if (userRole !== "admin" && userRole !== "super_admin") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center bg-[var(--color-bg)] border border-[var(--color-muted)] rounded-2xl shadow-sm">
        <ShieldAlert className="w-16 h-16 text-[var(--color-accent)] mb-4" />
        <h1 className="text-2xl font-bold font-heading text-[var(--color-text)]">Unauthorized Access</h1>
        <p className="text-[var(--color-muted)] max-w-md mt-2 text-sm">
          Order and ticket lookups are strictly reserved for administrative accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-heading mb-1 text-[var(--color-text)] flex items-center gap-2">
          <Search className="w-8 h-8 text-[var(--color-primary)]" /> Order &amp; Ticket Lookup
        </h1>
        <p className="text-[var(--color-muted)]">
          Search by order number, ticket ref / code, purchaser or holder name, email, or payment reference.
        </p>
      </div>

      <AdminOrderSearch />
    </div>
  );
}
