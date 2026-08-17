"use client";

import { useState, useEffect, useCallback } from "react";
import { Loader2, BellRing, BellOff, CheckCircle, Moon } from "lucide-react";
import {
  isPushSupported,
  getPermission,
  getSubscription,
  subscribe as subscribePush,
  unsubscribe as unsubscribePush,
  getVapidPublicKey,
} from "@/lib/mobile/push/push-client";

/**
 * Push-notification controls (PWA Phase 3). Self-contained — talks to
 * /api/notifications/preferences + the push-client. Feature-detects push and
 * hides the enable control on unsupported browsers (e.g. iOS non-standalone),
 * showing an "email reminders still on" note instead. Permission is NEVER
 * auto-requested — only on an explicit "Enable" click.
 *
 * `variant` controls which per-category toggles are shown:
 *   - "attendee" (default) — purchases, transfers, reminders, FlexPay, discovery
 *   - "organizer" — sales, FlexPay, affiliate, discovery
 */

interface CategoryDef {
  key: string;
  label: string;
  description: string;
}

const ATTENDEE_CATEGORIES: CategoryDef[] = [
  { key: "ticket_purchase", label: "Ticket purchases", description: "When your tickets are confirmed and ready." },
  { key: "ticket_transfers", label: "Ticket transfers", description: "When a ticket is sent to or from you." },
  { key: "event_reminders", label: "Event reminders", description: "Nudges before an event you're attending begins." },
  { key: "flexpay_updates", label: "FlexPay updates", description: "Installment reminders and completion alerts." },
  { key: "organizer_updates", label: "Organizer updates", description: "Announcements from organizers you follow." },
  { key: "new_event_alerts", label: "New events", description: "When an organizer you follow drops something new." },
];

const ORGANIZER_CATEGORIES: CategoryDef[] = [
  { key: "ticket_purchase", label: "New sales", description: "When someone buys a ticket to your event." },
  { key: "flexpay_updates", label: "FlexPay activity", description: "When a buyer starts or completes a plan." },
  { key: "affiliate_updates", label: "Affiliate sales", description: "When an affiliate drives a sale for you." },
  { key: "vendor_promotions", label: "Asikko updates", description: "New tools and community features." },
];

interface Prefs {
  categories: Record<string, boolean>;
  quiet_hours: { start: string; end: string; tz: string | null };
  critical_bypass: boolean;
  channels: { push?: boolean; email?: boolean };
}

const DEFAULTS: Prefs = {
  categories: {},
  quiet_hours: { start: "22:00", end: "07:00", tz: null },
  critical_bypass: false,
  channels: { push: true, email: true },
};

export default function PushNotificationSettings({
  variant = "attendee",
}: {
  variant?: "attendee" | "organizer";
}) {
  const categories = variant === "organizer" ? ORGANIZER_CATEGORIES : ATTENDEE_CATEGORIES;

  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Feature-detect + hydrate current subscription + server prefs.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const isSupported = isPushSupported() && !!getVapidPublicKey();
      if (cancelled) return;
      setSupported(isSupported);
      setPermission(getPermission());
      if (isSupported) {
        const sub = await getSubscription();
        if (!cancelled) setSubscribed(!!sub);
      }
      try {
        const res = await fetch("/api/notifications/preferences");
        if (res.ok) {
          const { preferences } = await res.json();
          if (!cancelled && preferences) {
            setPrefs({
              categories: (preferences.categories as Record<string, boolean>) ?? {},
              quiet_hours: preferences.quiet_hours ?? DEFAULTS.quiet_hours,
              critical_bypass: !!preferences.critical_bypass,
              channels: preferences.channels ?? DEFAULTS.channels,
            });
          }
        }
      } catch {
        // Non-fatal — keep defaults.
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleEnable = useCallback(async () => {
    setBusy(true);
    try {
      const sub = await subscribePush();
      setPermission(getPermission());
      setSubscribed(!!sub);
      if (sub) {
        // Ensure the push channel is on once they opt in.
        setPrefs((p) => ({ ...p, channels: { ...p.channels, push: true } }));
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const handleDisable = useCallback(async () => {
    setBusy(true);
    try {
      await unsubscribePush();
      setSubscribed(false);
    } finally {
      setBusy(false);
    }
  }, []);

  // Opt-out model: a missing category key means ON.
  const categoryOn = (key: string) => prefs.categories[key] !== false;

  const savePrefs = useCallback(async () => {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch("/api/notifications/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categories: prefs.categories,
          quiet_hours: prefs.quiet_hours,
          critical_bypass: prefs.critical_bypass,
          channels: prefs.channels,
        }),
      });
      if (res.ok) setSaved(true);
    } finally {
      setSaving(false);
    }
  }, [prefs]);

  if (loading) {
    return (
      <div className="mt-8 border-t border-[#E0DAD0] pt-6 flex items-center gap-2 text-sm text-zinc-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading push settings…
      </div>
    );
  }

  return (
    <div className="mt-8 border-t border-[#E0DAD0] pt-6">
      <h3 className="text-lg font-bold font-heading text-zinc-800 flex items-center gap-2">
        <BellRing className="w-5 h-5 text-[#FF3D1F]" /> Push notifications
      </h3>
      <p className="text-sm text-zinc-500 mt-1 mb-4">
        Get instant alerts on this device — even when Asikko isn&apos;t open.
      </p>

      {!supported ? (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-600">
          Push notifications aren&apos;t available on this device or browser. On
          iPhone, add Asikko to your Home Screen to enable them. Your email
          reminders stay on regardless.
        </div>
      ) : (
        <>
          {/* Enable / disable */}
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 p-4">
            <div className="flex items-center gap-3">
              {subscribed ? (
                <BellRing className="w-5 h-5 text-green-500" />
              ) : (
                <BellOff className="w-5 h-5 text-zinc-400" />
              )}
              <div>
                <p className="font-bold text-sm text-zinc-800">
                  {subscribed ? "Push enabled on this device" : "Enable push notifications"}
                </p>
                <p className="text-xs text-zinc-500">
                  {permission === "denied"
                    ? "Blocked in your browser settings — re-allow notifications for Asikko to enable."
                    : subscribed
                      ? "You'll receive alerts on this device."
                      : "We'll ask your browser for permission."}
                </p>
              </div>
            </div>
            {subscribed ? (
              <button
                type="button"
                onClick={handleDisable}
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold text-sm transition-all flex items-center gap-2"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Disable
              </button>
            ) : (
              <button
                type="button"
                onClick={handleEnable}
                disabled={busy || permission === "denied"}
                className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white font-bold text-sm transition-all flex items-center gap-2"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Enable
              </button>
            )}
          </div>

          {/* Per-category toggles */}
          <div className="mt-6 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">What to notify me about</p>
            {categories.map(({ key, label, description }) => (
              <label
                key={key}
                className="flex items-start gap-3 p-3 rounded-xl hover:bg-zinc-50 transition-all cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={categoryOn(key)}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      categories: { ...p.categories, [key]: e.target.checked },
                    }))
                  }
                  className="mt-1 w-4 h-4 rounded text-indigo-600 border-zinc-300 focus:ring-indigo-500"
                />
                <div>
                  <p className="font-bold text-sm text-zinc-800">{label}</p>
                  <p className="text-xs text-zinc-500">{description}</p>
                </div>
              </label>
            ))}
          </div>

          {/* Quiet hours */}
          <div className="mt-6 rounded-xl border border-zinc-200 p-4">
            <p className="font-bold text-sm text-zinc-800 flex items-center gap-2">
              <Moon className="w-4 h-4 text-indigo-500" /> Quiet hours
            </p>
            <p className="text-xs text-zinc-500 mt-1 mb-3">
              We&apos;ll hold non-urgent push during these hours (your email stays on).
            </p>
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-500">From</label>
                <input
                  type="time"
                  value={prefs.quiet_hours.start}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, quiet_hours: { ...p.quiet_hours, start: e.target.value } }))
                  }
                  className="block px-3 py-2 rounded-lg border border-zinc-200 text-sm font-medium outline-none focus:border-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-zinc-500">To</label>
                <input
                  type="time"
                  value={prefs.quiet_hours.end}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, quiet_hours: { ...p.quiet_hours, end: e.target.value } }))
                  }
                  className="block px-3 py-2 rounded-lg border border-zinc-200 text-sm font-medium outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <label className="mt-4 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.critical_bypass}
                onChange={(e) => setPrefs((p) => ({ ...p, critical_bypass: e.target.checked }))}
                className="mt-1 w-4 h-4 rounded text-indigo-600 border-zinc-300 focus:ring-indigo-500"
              />
              <div>
                <p className="font-bold text-sm text-zinc-800">Allow urgent alerts during quiet hours</p>
                <p className="text-xs text-zinc-500">
                  Time-sensitive alerts (purchases, transfers, entry) can still reach you.
                </p>
              </div>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-6">
            {saved && (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-green-600">
                <CheckCircle className="w-4 h-4" /> Saved
              </span>
            )}
            <button
              type="button"
              onClick={savePrefs}
              disabled={saving}
              className="px-6 py-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold transition-all shadow-lg shadow-indigo-500/10 flex items-center gap-2 cursor-pointer"
            >
              {saving && <Loader2 className="w-5 h-5 animate-spin" />}
              Save Push Preferences
            </button>
          </div>
        </>
      )}
    </div>
  );
}
