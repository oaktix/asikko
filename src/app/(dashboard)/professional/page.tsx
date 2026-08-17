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
  { icon: React.ReactNode; label: string; bg: string; text: string; message: string }
> = {
  pending: {
    icon: <Clock className="w-4 h-4 text-amber-500" />,
    label: "Under Review",
    bg: "bg-amber-500/10 border-amber-500/20",
    text: "text-amber-600",
    message: "Being reviewed by our team. Typically takes 1–2 business days.",
  },
  approved: {
    icon: <CheckCircle className="w-4 h-4 text-emerald-500" />,
    label: "Active & Live",
    bg: "bg-emerald-500/10 border-emerald-500/20",
    text: "text-emerald-600",
    message: "This profile is live and visible to all visitors.",
  },
  rejected: {
    icon: <AlertCircle className="w-4 h-4 text-red-500" />,
    label: "Not Approved",
    bg: "bg-red-500/10 border-red-500/20",
    text: "text-red-600",
    message: "This profile was not approved. Please contact support.",
  },
  suspended: {
    icon: <AlertCircle className="w-4 h-4 text-zinc-500" />,
    label: "Suspended",
    bg: "bg-zinc-500/10 border-zinc-500/20",
    text: "text-zinc-600",
    message: "This profile has been suspended. Please contact support.",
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
      <div className="p-8 max-w-2xl">
        <h1 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white mb-2">
          Professional Dashboard
        </h1>
        <p className="text-zinc-500 text-sm mb-8">
          Manage your professional profiles and receive bookings.
        </p>

        <div className="glass-card p-8 text-center">
          <span className="text-5xl block mb-4">🎯</span>
          <h2 className="text-xl font-bold font-heading text-zinc-900 dark:text-white mb-3">
            You don&apos;t have a professional profile yet
          </h2>
          <p className="text-zinc-500 text-sm mb-6 max-w-md mx-auto">
            Create your free professional profile to start receiving inquiries and bookings from event organisers across Nigeria.
          </p>
          <Link
            href="/professionals/register"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-sm transition-all shadow-md shadow-indigo-500/10"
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
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
        <div>
          <h1 className="text-2xl font-bold font-heading text-zinc-900 dark:text-white">
            Your Professional Profiles
          </h1>
          <p className="text-zinc-500 text-sm mt-1">
            {professionals.length} profile{professionals.length !== 1 ? "s" : ""} across your categories.
          </p>
        </div>
        <Link
          href="/professionals/register"
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-sm transition-all shadow-md shadow-indigo-500/10 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> Register in a new category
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
    <div className="glass-card p-5 md:p-6 space-y-5">
      {/* Card header */}
      <div className="flex flex-col sm:flex-row sm:items-start gap-4 justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold font-heading text-zinc-900 dark:text-white truncate">
              {professional.business_name || professional.professional_name}
            </h2>
            {professional.verified && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 border border-blue-500/20 uppercase tracking-wider">
                <BadgeCheck className="w-3 h-3" /> Verified
              </span>
            )}
            {professional.featured && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20 uppercase tracking-wider">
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
        <div className="flex gap-2 flex-shrink-0">
          {professional.status === "approved" && professional.slug && (
            <Link
              href={`/professionals/${professional.slug}`}
              target="_blank"
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E0DAD0] dark:border-white/10 text-zinc-600 dark:text-zinc-300 font-bold text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-all"
            >
              <ExternalLink className="w-3.5 h-3.5" /> View
            </Link>
          )}
          <Link
            href={`/professional/settings?profile=${professional.id}`}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold text-sm transition-all"
          >
            <Edit className="w-3.5 h-3.5" /> Manage
          </Link>
        </div>
      </div>

      {/* Status banner */}
      <div className={`flex items-start gap-3 p-3 rounded-xl border ${status.bg}`}>
        {status.icon}
        <div>
          <p className={`font-bold text-sm ${status.text}`}>{status.label}</p>
          <p className="text-xs text-zinc-500 mt-0.5">{message}</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat
          icon={<Eye className="w-4 h-4 text-indigo-500" />}
          value={professional.profile_views.toLocaleString()}
          label="Profile Views"
        />
        <Stat
          icon={<MessageSquare className="w-4 h-4 text-amber-500" />}
          value={professional.inquiry_count.toLocaleString()}
          label="Inquiries"
          href={`/professional/inquiries?profile=${professional.id}`}
        />
        <Stat
          icon={<Star className="w-4 h-4 text-amber-500 fill-amber-500" />}
          value={professional.total_reviews > 0 ? professional.average_rating.toFixed(1) : "—"}
          label={`${professional.total_reviews} Reviews`}
        />
        <Stat
          icon={<TrendingUp className="w-4 h-4 text-emerald-500" />}
          value={professional.total_bookings.toLocaleString()}
          label="Bookings"
        />
      </div>

      {/* Per-profile quick actions */}
      <div className="flex flex-wrap gap-2 pt-1">
        <ProfileLink href={`/professional/portfolio?profile=${professional.id}`} label="Portfolio" emoji="🖼️" />
        <ProfileLink
          href={`/professional/inquiries?profile=${professional.id}`}
          label="Inquiries"
          emoji="📨"
          badge={professional.inquiry_count > 0 ? `${professional.inquiry_count}` : undefined}
        />
        <ProfileLink href={`/professional/settings?profile=${professional.id}`} label="Settings" emoji="⚙️" />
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
      <div className="mb-2">{icon}</div>
      <div className="text-xl font-extrabold text-zinc-900 dark:text-white">{value}</div>
      <div className="text-[11px] text-zinc-500 mt-0.5">{label}</div>
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="rounded-xl border border-[#E0DAD0] dark:border-white/10 p-4 hover:border-indigo-500/30 transition-all block"
      >
        {inner}
      </Link>
    );
  }
  return (
    <div className="rounded-xl border border-[#E0DAD0] dark:border-white/10 p-4">{inner}</div>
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
      className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E0DAD0] dark:border-white/10 text-zinc-700 dark:text-zinc-300 font-bold text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800 hover:text-indigo-500 transition-all"
    >
      <span>{emoji}</span> {label}
      {badge && (
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-white">
          {badge}
        </span>
      )}
    </Link>
  );
}
