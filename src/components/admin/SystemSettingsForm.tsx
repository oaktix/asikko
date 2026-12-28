"use client";

import { useState } from "react";
import { 
  Percent, 
  ToggleLeft, 
  ToggleRight, 
  Megaphone, 
  Database, 
  Loader2, 
  CheckCircle, 
  AlertCircle,
  Copy,
  Check
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface SystemSettings {
  platform_markup_fee: number;
  zero_fee_mode: boolean;
  global_announcement: string;
  enable_guest_checkout: boolean;
  enable_qr_sound: boolean;
  event_site_price: number;
}

interface SystemSettingsFormProps {
  initialSettings: SystemSettings;
}

export default function SystemSettingsForm({ initialSettings }: SystemSettingsFormProps) {
  const [settings, setSettings] = useState<SystemSettings>(initialSettings);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSql, setShowSql] = useState(false);
  const [copied, setCopied] = useState(false);
  const supabase = createClient();

  const sqlDDL = `-- CREATE THE INFRASTRUCTURE SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.system_configurations (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz DEFAULT NOW()
);

-- ENABLE ROW LEVEL SECURITY
ALTER TABLE public.system_configurations ENABLE ROW LEVEL SECURITY;

-- ALLOW PUBLIC READING OF SYSTEM ANNOUNCEMENTS
CREATE POLICY "Allow public select of settings" ON public.system_configurations
  FOR SELECT USING (true);

-- RESTRICT WRITING EXCLUSIVELY TO SUPER ADMINS
CREATE POLICY "Allow super admins all actions" ON public.system_configurations
  FOR ALL USING (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'super_admin'
  );

-- INSERT DEFAULT STARTING METRICS
INSERT INTO public.system_configurations (key, value)
VALUES 
  ('platform_markup', '{"percentage": 4.0, "zero_fee_mode": false}'::jsonb),
  ('general_configs', '{"global_announcement": "Enjoy zero platform charges on selected events!", "enable_guest_checkout": true, "enable_qr_sound": true}'::jsonb)
ON CONFLICT (key) DO NOTHING;`;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      // Upsert Platform Markup configuration
      const { error: err1 } = await supabase
        .from("system_configurations")
        .upsert({
          key: "platform_markup",
          value: {
            percentage: Number(settings.platform_markup_fee),
            zero_fee_mode: settings.zero_fee_mode
          }
        });

      // Upsert General system configurations
      const { error: err2 } = await supabase
        .from("system_configurations")
        .upsert({
          key: "general_configs",
          value: {
            global_announcement: settings.global_announcement,
            enable_guest_checkout: settings.enable_guest_checkout,
            enable_qr_sound: settings.enable_qr_sound
          }
        });

      if (!(settings.event_site_price > 0)) throw new Error("Website price must be above zero.");
      const { error: err3 } = await supabase
        .from("system_configurations")
        .upsert({ key: "event_site_price", value: { amount: Math.round(settings.event_site_price) } });

      if (err1 || err2 || err3) {
        throw new Error(err1?.message || err2?.message || err3?.message || "Failed to update configurations row.");
      }

      setSuccessMsg("Global platform settings updated and persisted successfully!");
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch {
      setErrorMsg(
        "Could not save to Supabase. This usually means the 'system_configurations' table is missing. Click the SQL table script below to set it up!"
      );
    } finally {
      setLoading(false);
    }
  }

  function handleCopySql() {
    navigator.clipboard.writeText(sqlDDL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-8">
      {successMsg && (
        <div className="bg-bamboo-50 border border-bamboo-200 rounded-xl p-4 flex items-center gap-2.5 text-sm text-bamboo-700 font-semibold shadow-sm animate-in fade-in duration-200">
          <CheckCircle className="w-5 h-5 text-DAFB71" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-flame-50 border border-flame-200 rounded-xl p-4 flex items-center gap-2.5 text-sm text-flame-700 font-semibold shadow-sm animate-in fade-in duration-200">
          <AlertCircle className="w-5 h-5 text-EE3D5A shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Platforms markup fee settings */}
        <div className="lg:col-span-2 space-y-6">
          {/* Card 1: Platform Markup fee */}
          <div className="p-6 bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 shadow-sm rounded-[20px] space-y-6">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white flex items-center gap-2 border-b border-black/[0.06] dark:border-white/10 pb-4">
              <Percent className="w-4 h-4 text-[#FF3D1F]" /> Global Platform Markup Fee
            </h2>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <label htmlFor="markup-fee-input" className="font-semibold text-sm text-zinc-900 dark:text-white">Platform Charge Percentage</label>
                  <p className="text-xs text-zinc-500">The commission rate automatically deducted from gross sales.</p>
                </div>
                <div className="flex items-center gap-1.5 bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 px-3.5 py-1.5 rounded-full font-semibold font-mono text-zinc-900 dark:text-white text-sm">
                  <input
                    id="markup-fee-input"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={settings.platform_markup_fee}
                    onChange={(e) => setSettings({ ...settings, platform_markup_fee: Number(e.target.value) })}
                    className="w-12 bg-transparent text-right outline-none font-semibold text-zinc-900 dark:text-white focus:text-[#FF3D1F] transition-colors"
                  />
                  <span>%</span>
                </div>
              </div>

              {/* Styled Range Slider */}
              <input
                type="range"
                min="0"
                max="20"
                step="0.5"
                value={settings.platform_markup_fee}
                onChange={(e) => setSettings({ ...settings, platform_markup_fee: Number(e.target.value) })}
                className="w-full h-1.5 bg-zinc-100 dark:bg-white/10 rounded-full appearance-none cursor-pointer accent-[#FF3D1F]"
                aria-label="Platform Charge Percentage Slider"
              />

              <div className="border-t border-black/[0.06] dark:border-white/10 pt-4 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-sm text-zinc-900 dark:text-white block">Promotional Zero-Fee Mode</span>
                  <span className="text-xs text-zinc-500">Temporarily suspend all platform fees globally.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, zero_fee_mode: !settings.zero_fee_mode })}
                  className="focus:outline-none cursor-pointer"
                  aria-label="Toggle Promotional Zero-Fee Mode"
                >
                  {settings.zero_fee_mode ? (
                    <ToggleRight className="w-10 h-10 text-bamboo-600 dark:text-bamboo-400 transition-transform active:scale-95" />
                  ) : (
                    <ToggleLeft className="w-10 h-10 text-zinc-300 dark:text-zinc-600 transition-transform active:scale-95" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="p-6 bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 shadow-sm rounded-[20px] flex items-center justify-between gap-4">
            <div>
              <label htmlFor="site-price-input" className="font-semibold text-sm text-zinc-900 dark:text-white">Event website price (₦)</label>
              <p className="text-xs text-zinc-500">One-time fee per event.</p>
            </div>
            <input
              id="site-price-input"
              type="number"
              min="1"
              step="1"
              value={settings.event_site_price}
              onChange={(e) => setSettings({ ...settings, event_site_price: Number(e.target.value) })}
              className="w-32 rounded-full border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-white/5 px-4 py-2 text-right font-mono text-sm font-semibold text-zinc-900 dark:text-white outline-none"
            />
          </div>

          {/* Card 2: Announcements */}
          <div className="p-6 bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 shadow-sm rounded-[20px] space-y-6">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white flex items-center gap-2 border-b border-black/[0.06] dark:border-white/10 pb-4">
              <Megaphone className="w-4 h-4 text-[#FF3D1F]" /> Platform-wide Global Banner
            </h2>

            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="announcement-input" className="text-sm font-semibold text-zinc-900 dark:text-white">Announcement Banner Message</label>
                <textarea
                  id="announcement-input"
                  value={settings.global_announcement}
                  onChange={(e) => setSettings({ ...settings, global_announcement: e.target.value })}
                  placeholder="Enter message to display across the header of all platform pages..."
                  rows={3}
                  className="w-full px-4 py-3 rounded-[16px] bg-zinc-50 dark:bg-white/5 border border-black/10 dark:border-white/10 focus:border-black dark:focus:border-white outline-none transition-colors text-sm resize-none font-medium text-zinc-900 dark:text-white placeholder:text-zinc-400"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Feature Flags */}
        <div className="space-y-6">
          <div className="p-6 bg-white dark:bg-[#16181A] border border-black/[0.08] dark:border-white/10 shadow-sm rounded-[20px] space-y-6">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white flex items-center gap-2 border-b border-black/[0.06] dark:border-white/10 pb-4">
              System Feature Flags
            </h2>

            <div className="space-y-4">
              {/* Flag 1 */}
              <div className="flex items-center justify-between py-2 border-b border-black/[0.06] dark:border-white/10">
                <div>
                  <span className="font-semibold text-sm text-zinc-900 dark:text-white block">Guest Checkout</span>
                  <span className="text-xs text-zinc-500">Allow bookings without accounts.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, enable_guest_checkout: !settings.enable_guest_checkout })}
                  className="focus:outline-none cursor-pointer"
                  aria-label="Toggle Guest Checkout"
                >
                  {settings.enable_guest_checkout ? (
                    <ToggleRight className="w-10 h-10 text-bamboo-600 dark:text-bamboo-400" />
                  ) : (
                    <ToggleLeft className="w-10 h-10 text-zinc-300 dark:text-zinc-600" />
                  )}
                </button>
              </div>

              {/* Flag 2 */}
              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-sm text-zinc-900 dark:text-white block">Camera Scan Audio</span>
                  <span className="text-xs text-zinc-500">Chime on successful scanner validation.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, enable_qr_sound: !settings.enable_qr_sound })}
                  className="focus:outline-none cursor-pointer"
                  aria-label="Toggle Camera Scan Audio"
                >
                  {settings.enable_qr_sound ? (
                    <ToggleRight className="w-10 h-10 text-bamboo-600 dark:text-bamboo-400" />
                  ) : (
                    <ToggleLeft className="w-10 h-10 text-zinc-300 dark:text-zinc-600" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-full bg-black dark:bg-white text-white dark:text-black font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 shadow-sm cursor-pointer text-sm disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Save & Publish System Configs
          </button>
        </div>
      </form>

      {/* SQL Setup utility */}
      <div className="glass-card bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
        <button
          type="button"
          onClick={() => setShowSql(!showSql)}
          className="w-full flex items-center justify-between p-6 hover:bg-zinc-850/50 transition-colors text-left focus:outline-none"
        >
          <div className="flex items-center gap-3">
            <Database className="w-5 h-5 text-flame-400" />
            <div>
              <span className="font-bold text-white block text-sm">Supabase Database SQL Creator</span>
              <span className="text-xs text-zinc-400">Show PostgreSQL script to initialize target configurations table.</span>
            </div>
          </div>
          <span className="text-xs text-flame-400 font-bold hover:text-flame-300">
            {showSql ? "Hide Script" : "Show Script"}
          </span>
        </button>

        {showSql && (
          <div className="p-6 border-t border-zinc-850 bg-zinc-950 font-mono text-xs text-zinc-300 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-zinc-550">Copy and paste this script in your Supabase SQL Editor:</span>
              <button
                type="button"
                onClick={handleCopySql}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-zinc-700 hover:text-white font-bold text-zinc-400 transition-all cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-bamboo-400" /> : <Copy className="w-4 h-4" />}
                {copied ? "Copied" : "Copy SQL Code"}
              </button>
            </div>
            <pre className="overflow-x-auto bg-zinc-900/60 p-4 rounded-xl border border-zinc-850 max-h-60 leading-relaxed scrollbar-thin select-all">
              {sqlDDL}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
