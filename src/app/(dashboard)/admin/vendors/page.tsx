import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import VendorManagementList from "@/components/admin/VendorManagementList";
import { getVendorProfilesWithEmails } from "@/lib/admin/events";

export const dynamic = "force-dynamic";

export default async function AdminVendorsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/admin");

  // Fetch role to ensure admin or super_admin status
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const userRole = profile?.role || user.user_metadata?.role;

  if (userRole !== "admin" && userRole !== "super_admin") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center bg-[var(--color-bg)] border border-[var(--color-muted)] rounded-2xl shadow-sm">
        <ShieldAlert className="w-16 h-16 text-[var(--color-accent)] mb-4" />
        <h1 className="text-2xl font-bold font-heading text-[var(--color-text)]">Unauthorized Access</h1>
        <p className="text-[var(--color-muted)] max-w-md mt-2 text-sm">
          Registered vendors management can only be accessed by platform administrators.
        </p>
      </div>
    );
  }

  const vendors = await getVendorProfilesWithEmails();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2.5">
          <ShieldCheck className="w-8 h-8 text-[#FF3D1F]" /> Platform Partners & Vendors
        </h1>
        <p className="text-zinc-500">Monitor merchant accounts, review company details, and verify merchant partnerships.</p>
      </div>

      <VendorManagementList initialVendors={vendors || []} />
    </div>
  );
}
