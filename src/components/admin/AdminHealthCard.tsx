import Link from "next/link";
import type { HealthSection, StatItem } from "@/lib/admin/health-sections";

interface Props {
  section: HealthSection & { stats: StatItem[] };
}

function StatusDot({ status }: { status?: StatItem["status"] }) {
  if (!status || status === "ok") return null;
  const colors = {
    warning: "bg-gold-500",
    alert: "bg-[#FF3D1F]",
  };
  return (
    <span className={`inline-block w-2 h-2 rounded-full ml-1.5 ${colors[status]} animate-pulse`} />
  );
}

export default function AdminHealthCard({ section }: Props) {
  const hasAlert = section.stats.some((s) => s.status === "alert");
  const hasWarning = !hasAlert && section.stats.some((s) => s.status === "warning");

  return (
    <Link
      href={section.href}
      className={`rounded-[20px] p-5 transition-all group block shadow-sm border ${
        hasAlert
          ? "bg-white dark:bg-[#16181A] border-[#FF3D1F]/30 hover:border-[#FF3D1F]"
          : hasWarning
          ? "bg-white dark:bg-[#16181A] border-gold-500/30 hover:border-gold-500"
          : "bg-white dark:bg-[#16181A] border-black/[0.08] dark:border-white/10 hover:border-black/20 dark:hover:border-white/20"
      }`}
    >
      {/* Section header */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-2xl">{section.icon}</span>
        {hasAlert && (
          <span className="text-[11px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/20">
            Action Needed
          </span>
        )}
        {hasWarning && !hasAlert && (
          <span className="text-[11px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-gold-500/10 text-gold-600 dark:text-gold-400 border border-gold-500/20">
            Attention
          </span>
        )}
      </div>

      <h3 className="font-semibold text-sm text-zinc-900 dark:text-white mb-3 group-hover:text-[#FF3D1F] transition-colors">
        {section.title}
      </h3>

      {/* Stats list */}
      <div className="space-y-2">
        {section.stats.map((stat, i) => (
          <div key={i} className="flex items-center justify-between text-xs">
            <span className="text-zinc-500">{stat.label}</span>
            <span
              className={`font-semibold ${
                stat.status === "alert"
                  ? "text-[#FF3D1F]"
                  : stat.status === "warning"
                  ? "text-gold-600 dark:text-gold-400"
                  : stat.status === "ok"
                  ? "text-bamboo-600 dark:text-bamboo-400"
                  : "text-zinc-800 dark:text-zinc-200"
              }`}
            >
              {stat.value}
              <StatusDot status={stat.status} />
            </span>
          </div>
        ))}
      </div>

      {/* View section arrow */}
      <div className="mt-4 pt-3 border-t border-black/[0.06] dark:border-white/10 flex items-center justify-end">
        <span className="text-[10px] text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white transition-colors font-semibold uppercase tracking-wider">
          View section →
        </span>
      </div>
    </Link>
  );
}
