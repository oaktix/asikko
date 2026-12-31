import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { DEFAULT_PLATFORM_FEE_PERCENT } from "@/lib/fees";
import { Settings, ShieldAlert, Key } from "lucide-react";
import SystemSettingsForm from "@/components/admin/SystemSettingsForm";
import { adminSupabase } from "@/lib/supabase/admin";
import { getSlotUsage, SLOT_WARNING_AT } from "@/lib/sites/slots";

export const dynamic = "force-dynamic";

export default async function AdminSystemPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/admin");

  // Fetch role to ensure only super_admins can access system configs
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const userRole = profile?.role;

  if (userRole !== "super_admin") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-8 text-center bg-[var(--color-bg)] border border-[var(--color-muted)] rounded-2xl shadow-sm">
        <ShieldAlert className="w-16 h-16 text-[var(--color-accent)] mb-4" />
        <h1 className="text-2xl font-bold font-heading text-[var(--color-text)]">Unauthorized Access</h1>
        <p className="text-[var(--color-muted)] max-w-md mt-2 text-sm">
          System settings and global platform markup fees can only be managed by **Super Admins**.
        </p>
      </div>
    );
  }

  // Defaults for keys that have never been saved. Not used when the lookup fails.
  const currentSettings = {
    platform_markup_fee: DEFAULT_PLATFORM_FEE_PERCENT,
    zero_fee_mode: false,
    global_announcement: "",
    enable_guest_checkout: true,
    enable_qr_sound: true,
    event_site_price: 30000,
  };

  const { data: configData, error: configError } = await supabase
    .from("system_configurations")
    .select("*");
  if (configError) console.error("System settings lookup failed:", configError.message);

  if (configData && configData.length > 0) {
    const markupData = configData.find((c) => c.key === "platform_markup");
    const generalData = configData.find((c) => c.key === "general_configs");

    const sitePrice = Number(configData.find((c) => c.key === "event_site_price")?.value?.amount);
    if (sitePrice > 0) currentSettings.event_site_price = sitePrice;

    if (markupData?.value) {
      currentSettings.platform_markup_fee = markupData.value.percentage ?? DEFAULT_PLATFORM_FEE_PERCENT;
      currentSettings.zero_fee_mode = markupData.value.zero_fee_mode ?? false;
    }
    if (generalData?.value) {
      currentSettings.global_announcement = generalData.value.global_announcement ?? currentSettings.global_announcement;
      currentSettings.enable_guest_checkout = generalData.value.enable_guest_checkout ?? true;
      currentSettings.enable_qr_sound = generalData.value.enable_qr_sound ?? true;
    }
  }

  const slots = await getSlotUsage(adminSupabase());
  const slotsUsed = slots ? slots.connected + slots.promised : 0;
  const slotsLow = Boolean(slots && slots.limit > 0 && slotsUsed >= Math.min(SLOT_WARNING_AT, slots.limit * 0.8));

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold font-heading mb-1 flex items-center gap-2.5">
          <Settings className="w-8 h-8 text-[#FF3D1F]" /> Platform Infrastructure & Settings
        </h1>
        <p className="text-[var(--color-muted)]">Configure global transaction fees, toggle operational feature flags, and publish announcements.</p>
      </div>

      <div className="bg-[#FF3D1F]/10 border border-[#FF3D1F]/20 rounded-xl p-4 text-xs text-[#FF3D1F] font-semibold flex items-center gap-3">
        <Key className="w-5 h-5 text-[#FF3D1F] shrink-0" />
        <div>
          <span className="font-bold">Database Check:</span> If you haven&apos;t done so, create the <code>system_configurations</code> table in your Supabase SQL Editor to make these settings fully database-persistent. (The panel uses safe default values automatically if the table isn&apos;t created yet!).
        </div>
      </div>

      <section className={`rounded-[20px] border p-6 ${slotsLow ? "border-[#FF3D1F] bg-[#FF3D1F]/10" : "border-black/[0.08] bg-white dark:border-white/10 dark:bg-[#16181A]"}`}>
        <h2 className="text-base font-semibold text-zinc-900 dark:text-white">Event website places</h2>
        {slots ? (
          <>
            <p className="mt-2 text-3xl font-bold tabular-nums text-zinc-900 dark:text-white">
              {slotsUsed}{slots.limit > 0 && <span className="text-lg text-zinc-500"> of {slots.limit}</span>}
            </p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {slots.connected} connected on Vercel, including your main site. {slots.promised} paid for or being paid for now.
            </p>
            {slotsLow && <p className="mt-2 text-sm font-semibold text-[#C2250C] dark:text-[#FF7A63]">Nearly full. New website sales stop when every place is taken. Vercel Pro removes the limit.</p>}
          </>
        ) : (
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Couldn&apos;t reach Vercel, so website sales are paused. Check VERCEL_API_TOKEN, VERCEL_PROJECT_ID and VERCEL_TEAM_ID.
          </p>
        )}
      </section>

      {configError ? (
        <p role="alert" className="rounded-[20px] border border-[#FF3D1F] bg-[#FF3D1F]/10 p-6 text-sm font-semibold text-[#C2250C] dark:text-[#FF7A63]">
          Your saved settings couldn&apos;t be loaded, so editing is off to avoid overwriting them. Refresh to try again.
        </p>
      ) : (
        <SystemSettingsForm initialSettings={currentSettings} />
      )}
    </div>
  );
}
