import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ResponsiveLayout from "@/components/dashboard/ResponsiveLayout";

// The professional area is its OWN workspace, owned by standalone professional
// accounts (a first-class role parallel to vendor/organizer). This shell is
// auth-gated here; role gating to the `professional` role is handled in
// middleware, which keeps this layout permissive and avoids a duplicate query.
export default async function ProfessionalDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/professional");
  }

  return <ResponsiveLayout role="professional">{children}</ResponsiveLayout>;
}
