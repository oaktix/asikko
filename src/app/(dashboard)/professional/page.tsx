import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Eye, MessageSquare, Star, TrendingUp,
  AlertCircle, CheckCircle, Clock, Edit, Plus, ExternalLink,
  BadgeCheck, Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProfessionalsByUserId } from "@/lib/professionals/queries";
import type { Professional } from "@/lib/professionals/types";

type StatusKey = Professional["status"];

const STATUS_CONFIG: Record<
  StatusKey,
  { icon: React.ReactNode; label: string; badgeClass: string; message: string }
> = {
  pending: {
    icon: <Clock className="w-3.5 h-3.5 text-gold-500" />,
    label: "Under Review",
    badgeClass: "bg-gold-500/10 text-gold-600 dark:text-gold-400 border-gold-500/20",
    message: "Being reviewed by our verification team. Typically takes 1–2 business days.",
  },
  approved: {
    icon: <CheckCircle className="w-3.5 h-3.5 text-bamboo-600 dark:text-bamboo-400" />,
    label: "Active & Live",
    badgeClass: "bg-bamboo-500/10 text-bamboo-600 dark:text-bamboo-400 border-bamboo-500/20",
    message: "Profile is verified and visible to event organisers across Nigeria.",
  },
  rejected: {
    icon: <AlertCircle className="w-3.5 h-3.5 text-[#FF3D1F]" />,
    label: "Not Approved",
    badgeClass: "bg-[#FF3D1F]/10 text-[#FF3D1F] border-[#FF3D1F]/20",
    message: "This profile was not approved. Please contact support or update your credentials.",
  },
  suspended: {
    icon: <AlertCircle className="w-3.5 h-3.5 text-zinc-500" />,
    label: "Suspended",
    badgeClass: "bg-zinc-500/10 text-zinc-500 border-zinc-500/20",
    message: "This profile has been temporarily suspended. Please reach out to support.",
  },
};

export default async function ProfessionalDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const professionals = await getProfessionalsByUserId(user.id);

  // No profile yet — prompt to register the first one
  if (professionals.length === 0) {
    return (
      <div className="p-6 md:p-8 max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-zinc-900 dark:text-white">
            Professional Workspace
          </h1>
          <p className="text-zinc-500 text-sm mt-1">
            Manage your verified talent profile and client inquiries.
          </p>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-10 text-center shadow-sm">
          <div className="w-14 h-14 rounded-full bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-6 h-6 text-[#FF3D1F]" />
          </div>
          <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-white mb-2">
            No professional profile registered yet
          </h2>
          <p className="text-zinc-500 text-sm mb-6 max-w-md mx-auto">
            Create your verified vendor listing to start receiving direct booking inquiries from event organisers nationwide.
          </p>
          <Link
            href="/professionals/register"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-black dark:bg-white text-white dark:text-black font-semibold text-sm hover:opacity-90 transition-opacity shadow-sm"
          >
            <Plus className="w-4 h-4" /> Create Professional Profile
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-5xl space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between border-b border-black/[0.08] dark:border-white/10 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-zinc-900 dark:text-white">
            Professional Workspace
          </h1>
          <p className="text-zinc-500 text-sm mt-1">
            {professionals.length} active profile{professionals.length !== 1 ? "s" : ""} across your service disciplines.
          </p>
        </div>
        <Link
          href="/professionals/register"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-black dark:bg-white text-white dark:text-black font-semibold text-sm hover:opacity-90 transition-opacity whitespace-nowrap self-start sm:self-auto shadow-sm"
        >
          <Plus className="w-4 h-4" /> Register New Category
        </Link>
      </div>

      {/* Profile cards */}
      <div className="space-y-6">
        {professionals.map((professional) => (
          <ProfileCard key={professional.id} professional={professional} />
        ))}
      </div>
    </div>
  );
}

function ProfileCard({ professional }: { professional: Professional }) {
  const status = STATUS_CONFIG[professional.status];
  const message =
    professional.status === "rejected" && professional.rejection_reason
      ? professional.rejection_reason
      : status.message;

  return (
    <div className="rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 p-6 md:p-7 space-y-6 shadow-sm">
      {/* Card header */}
      <div className="flex flex-col sm:flex-row sm:items-start gap-4 justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg sm:text-xl font-bold font-heading text-zinc-900 dark:text-white truncate">
              {professional.business_name || professional.professional_name}
            </h2>
            {professional.verified && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-bamboo-500/10 text-bamboo-600 dark:text-bamboo-400 border border-bamboo-500/20 uppercase tracking-wider">
                <BadgeCheck className="w-3 h-3" /> Verified
              </span>
            )}
            {professional.featured && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/20 uppercase tracking-wider">
                <Sparkles className="w-3 h-3" /> Featured
              </span>
            )}
          </div>
          <p className="text-zinc-500 text-sm mt-1">
            {professional.category?.name ?? "Uncategorised"}
            {[professional.city, professional.state].filter(Boolean).length > 0 && (
              <> · {[professional.city, professional.state].filter(Boolean).join(", ")}</>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {professional.status === "approved" && professional.slug && (
            <Link
              href={`/professionals/${professional.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-black/10 dark:border-white/10 text-zinc-800 dark:text-zinc-200 font-semibold text-xs hover:border-black/30 dark:hover:border-white/30 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Public View
            </Link>
          )}
          <Link
            href={`/professional/settings?profile=${professional.id}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black font-semibold text-xs hover:opacity-90 transition-opacity shadow-sm"
          >
            <Edit className="w-3.5 h-3.5" /> Edit Profile
          </Link>
        </div>
      </div>

      {/* Status banner */}
      <div className={`flex items-start gap-3 p-3.5 rounded-[16px] border ${status.badgeClass}`}>
        <div className="mt-0.5">{status.icon}</div>
        <div>
          <p className="font-semibold text-xs uppercase tracking-wider">{status.label}</p>
          <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">{message}</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat
          icon={<Eye className="w-4 h-4 text-zinc-400" />}
          value={professional.profile_views.toLocaleString()}
          label="Profile Views"
        />
        <Stat
          icon={<MessageSquare className="w-4 h-4 text-zinc-400" />}
          value={professional.inquiry_count.toLocaleString()}
          label="Inquiries"
          href={`/professional/inquiries?profile=${professional.id}`}
        />
        <Stat
          icon={<Star className="w-4 h-4 text-gold-500 fill-gold-500" />}
          value={professional.total_reviews > 0 ? professional.average_rating.toFixed(1) : "—"}
          label={`${professional.total_reviews} Reviews`}
        />
        <Stat
          icon={<TrendingUp className="w-4 h-4 text-bamboo-500" />}
          value={professional.total_bookings.toLocaleString()}
          label="Confirmed Bookings"
        />
      </div>

      {/* Per-profile quick actions */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/[0.06] dark:border-white/10">
        <ProfileLink href={`/professional/portfolio?profile=${professional.id}`} label="Portfolio Gallery" emoji="🖼️" />
        <ProfileLink
          href={`/professional/inquiries?profile=${professional.id}`}
          label="Client Inquiries"
          emoji="📨"
          badge={professional.inquiry_count > 0 ? `${professional.inquiry_count}` : undefined}
        />
        <ProfileLink href={`/professional/settings?profile=${professional.id}`} label="Service Settings" emoji="⚙️" />
      </div>
    </div>
  );
}

function Stat({
  icon,
  value,
  label,
  href,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  href?: string;
}) {
  const inner = (
    <>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-bold font-mono text-zinc-900 dark:text-white">{value}</div>
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="rounded-[16px] bg-zinc-50 dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/10 p-4 hover:border-black/20 dark:hover:border-white/20 transition-colors block"
      >
        {inner}
      </Link>
    );
  }
  return (
    <div className="rounded-[16px] bg-zinc-50 dark:bg-white/[0.03] border border-black/[0.06] dark:border-white/10 p-4">
      {inner}
    </div>
  );
}

function ProfileLink({
  href,
  label,
  emoji,
  badge,
}: {
  href: string;
  label: string;
  emoji: string;
  badge?: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-zinc-800 dark:text-zinc-200 font-semibold text-xs hover:border-black/30 dark:hover:border-white/30 transition-colors"
    >
      <span>{emoji}</span> {label}
      {badge && (
        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[#FF3D1F] text-white">
          {badge}
        </span>
      )}
    </Link>
  );
}
