import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import ProfessionalCarousel from "./ProfessionalCarousel";
import type { ProfessionalCategory, Professional } from "@/lib/professionals/types";

interface HomepageProfessionalsSectionProps {
  categoryGroups: { category: ProfessionalCategory; professionals: Professional[] }[];
}

export default function HomepageProfessionalsSection({
  categoryGroups,
}: HomepageProfessionalsSectionProps) {
  if (categoryGroups.length === 0) return null;

  return (
    <div className="w-full mb-24 relative z-10">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-12">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-500/10 text-xs font-bold text-gold-600 uppercase tracking-wide">
              <Users className="w-3.5 h-3.5" /> Event Professionals
            </span>
          </div>
          <h2 className="text-3xl font-bold font-heading text-flame-500 tracking-tight">
            Discover Event Professionals
          </h2>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5 max-w-lg">
            Find and hire verified MCs, DJs, Caterers, Photographers, and hundreds more event professionals across Nigeria.
          </p>
        </div>
        <Link
          href="/professionals"
          className="flex items-center gap-1.5 text-flame-500 hover:text-flame-600 transition-colors font-bold text-sm mt-4 sm:mt-0 group"
        >
          Browse all professionals <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>

      {/* Category Carousels */}
      <div>
        {categoryGroups.map(({ category, professionals }) => (
          <ProfessionalCarousel
            key={category.id}
            category={category}
            professionals={professionals}
          />
        ))}
      </div>

      {/* CTA Banner */}
      <div className="mt-12 rounded-[20px] bg-black text-white p-8 sm:p-10 flex flex-col sm:flex-row items-center justify-between gap-6 border border-white/10 shadow-lg">
        <div className="text-center sm:text-left max-w-lg">
          <span className="text-xs font-bold uppercase tracking-wider text-[#FF3D1F] block mb-1">
            Directory Membership
          </span>
          <h3 className="text-2xl font-bold font-heading text-white mb-2">
            Are you an event professional?
          </h3>
          <p className="text-[#8D969E] text-sm leading-relaxed">
            Create your profile and start receiving direct inquiries from thousands of event organizers across Nigeria. Free forever, 0% cut taken.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0 w-full sm:w-auto">
          <Link
            href="/professionals/register"
            className="px-7 py-3 rounded-full bg-white text-black hover:bg-zinc-200 font-bold text-sm transition-all active:scale-[0.97] text-center cursor-pointer shadow-md"
          >
            Join as a Professional
          </Link>
          <Link
            href="/professionals"
            className="px-7 py-3 rounded-full bg-white/10 hover:bg-white/15 text-white font-bold text-sm transition-all border border-white/15 text-center cursor-pointer"
          >
            Browse Directory
          </Link>
        </div>
      </div>
    </div>
  );
}
