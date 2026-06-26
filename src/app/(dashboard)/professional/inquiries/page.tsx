import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getProfessionalsByUserId,
  getInquiriesForProfessionalId,
} from "@/lib/professionals/queries";
import ProfessionalInquiriesView, {
  type InquiryProfileSummary,
} from "@/components/professionals/ProfessionalInquiriesView";
import type { ProfessionalInquiry } from "@/lib/professionals/types";

export default async function ProfessionalInquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const professionals = await getProfessionalsByUserId(user.id);
  if (professionals.length === 0) redirect("/professional");

  // Fetch inquiries per profile so each can be labelled and filtered.
  const inquiryLists = await Promise.all(
    professionals.map((p) => getInquiriesForProfessionalId(p.id))
  );

  const inquiriesByProfile: Record<string, ProfessionalInquiry[]> = {};
  professionals.forEach((p, i) => {
    inquiriesByProfile[p.id] = inquiryLists[i];
  });

  const profiles: InquiryProfileSummary[] = professionals.map((p) => ({
    id: p.id,
    name: p.business_name || p.professional_name,
    categoryName: p.category?.name ?? null,
  }));

  const { profile: initialProfileId } = await searchParams;

  return (
    <ProfessionalInquiriesView
      profiles={profiles}
      inquiriesByProfile={inquiriesByProfile}
      initialProfileId={initialProfileId}
    />
  );
}
