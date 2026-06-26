import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ResponsiveLayout from "@/components/dashboard/ResponsiveLayout";

// The professional area is its OWN workspace, separate from the attendee /
// organizer dashboards. Any signed-in account can also have a professional
// profile, so this shell renders regardless of the account's primary role.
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
