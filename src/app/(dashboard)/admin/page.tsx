import { getSupabasePublishableKey, getSupabaseSecretKey } from "@/lib/supabase/keys";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import Link from "next/link";
import { ADMIN_SECTIONS } from "@/lib/admin/health-sections";
import { getHealthReport } from "@/lib/admin/health-probe";
import AdminHealthCard from "@/components/admin/AdminHealthCard";
import SpotlightCard from "@/components/ui/SpotlightCard";
import RollingNumber from "@/components/ui/RollingNumber";
import { ShieldCheck, AlertTriangle, AlertCircle, Activity, UserCog } from "lucide-react";

export const metadata: Metadata = {
  title: "Platform Health – ASIKKO Admin",
  description: "Live summary of all admin sections.",
};

export default async function AdminDashboardPage() {
  // Server-side auth check
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabasePublishableKey(),
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll() {},
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin");

  // profiles.role only: user_metadata can be set by the user.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  const role = profile?.role as string | undefined;
  if (role !== "admin" && role !== "super_admin") redirect("/dashboard");

  // Service role client for unrestricted data access
  const adminSupabase = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey()
  );

  // Filter sections by role, then fetch all stats in parallel
  const visibleSections = ADMIN_SECTIONS.filter(
    (s) => !s.superAdminOnly || role === "super_admin"
  );

  const healthReport = getHealthReport();
  const sectionsWithStats = await Promise.all(
    visibleSections.map(async (section) => {
      try {
        const stats = await section.fetchStats(adminSupabase);
        return { ...section, stats };
      } catch (err) {
        console.error(`Health section "${section.id}" fetchStats failed:`, err);
        return { ...section, stats: [{ label: "Couldn't load", value: "Error", status: "warning" as const }] };
      }
    })
  );

  const health = await healthReport;
  const checked = health.services.filter((s) => s.state !== "not_configured");
  const down = checked.filter((s) => s.state === "down");

  const alertCount = sectionsWithStats.filter((s) =>
    s.stats.some((stat) => stat.status === "alert")
  ).length;
  const warningCount = sectionsWithStats.filter((s) =>
    s.stats.some((stat) => stat.status === "warning")
  ).length;

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.08] dark:border-white/10 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading tracking-tight text-zinc-900 dark:text-white mb-1">
            Platform Infrastructure
          </h1>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-zinc-500">Live operational telemetry.</span>
            {down.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/20">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF3D1F] animate-pulse" />
                {down.map((s) => s.name).join(", ")} not responding
              </span>
            ) : alertCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/20">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF3D1F] animate-pulse" />
                {alertCount} alert{alertCount > 1 ? "s" : ""} active
              </span>
            ) : warningCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gold-500/10 text-gold-600 dark:text-gold-400 border border-gold-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-gold-500" />
                {warningCount} warning{warningCount > 1 ? "s" : ""}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-bamboo-500/10 text-bamboo-600 dark:text-bamboo-400 border border-bamboo-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-bamboo-500" />
                All checked services responding
              </span>
            )}
          </div>
        </div>
        {role === "super_admin" && (
          <Link
            href="/admin/users"
            className="px-5 py-2.5 bg-black dark:bg-white text-white dark:text-black hover:opacity-90 rounded-full font-semibold text-sm transition-opacity inline-flex items-center gap-2 self-start sm:self-auto shadow-sm"
          >
            <UserCog className="w-4 h-4" /> Assign Roles
          </Link>
        )}
      </div>

      {/* Telemetry Metric Spotlight Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SpotlightCard className="p-5 rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold text-zinc-500">Monitored Modules</span>
            <Activity className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-zinc-900 dark:text-white">
            <RollingNumber target={visibleSections.length} />
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">Active subsystems</p>
        </SpotlightCard>

        <SpotlightCard className="p-5 rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold text-zinc-500">Action Required</span>
            <AlertCircle className={`w-4 h-4 ${alertCount > 0 ? "text-[#FF3D1F]" : "text-zinc-400"}`} />
          </div>
          <div className={`text-2xl sm:text-3xl font-bold font-mono ${alertCount > 0 ? "text-[#FF3D1F]" : "text-zinc-900 dark:text-white"}`}>
            <RollingNumber target={alertCount} />
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">Critical alerts</p>
        </SpotlightCard>

        <SpotlightCard className="p-5 rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold text-zinc-500">System Warnings</span>
            <AlertTriangle className={`w-4 h-4 ${warningCount > 0 ? "text-gold-500" : "text-zinc-400"}`} />
          </div>
          <div className={`text-2xl sm:text-3xl font-bold font-mono ${warningCount > 0 ? "text-gold-600 dark:text-gold-400" : "text-zinc-900 dark:text-white"}`}>
            <RollingNumber target={warningCount} />
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">Needs inspection</p>
        </SpotlightCard>

        <SpotlightCard className="p-5 rounded-[20px] bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs uppercase tracking-wider font-semibold text-zinc-500">Services Up</span>
            <ShieldCheck className={`w-4 h-4 ${down.length > 0 ? "text-[#FF3D1F]" : "text-bamboo-500"}`} />
          </div>
          <div className={`text-2xl sm:text-3xl font-bold font-mono ${down.length > 0 ? "text-[#FF3D1F]" : "text-bamboo-600 dark:text-bamboo-400"}`}>
            {checked.length - down.length}/{checked.length}
          </div>
          <p className="text-[11px] text-zinc-400 mt-1">Checked within the last minute</p>
        </SpotlightCard>
      </div>

      <ul className="grid grid-cols-2 lg:grid-cols-5 gap-3" aria-label="Service checks">
        {health.services.map((s) => (
          <li key={s.name} className="rounded-[16px] border border-black/[0.08] dark:border-white/10 bg-white dark:bg-[#16181A] px-4 py-3">
            <p className="text-xs font-semibold text-zinc-900 dark:text-white">{s.name}</p>
            <p className={`text-[11px] mt-0.5 ${s.state === "down" ? "text-[#FF3D1F] font-semibold" : "text-zinc-500"}`}>
              {s.state === "up" ? `Up, ${s.latencyMs} ms` : s.state === "down" ? `Down: ${s.detail}` : "Not set up"}
            </p>
          </li>
        ))}
      </ul>

      {/* Health grid — auto-populates from ADMIN_SECTIONS registry */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {sectionsWithStats.map((section) => (
          <AdminHealthCard key={section.id} section={section} />
        ))}
      </div>

      <p className="text-center text-xs text-zinc-400 dark:text-zinc-600 pt-4">
        {visibleSections.length} section{visibleSections.length !== 1 ? "s" : ""} actively monitored · System registry in <code className="font-mono text-zinc-500">src/lib/admin/health-sections.ts</code>
      </p>
    </div>
  );
}
