"use client";

import { useState } from "react";
import { User, Shield, Bell, Trash2, Eye, EyeOff, Loader2, CheckCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import InstallSettingsButton from "@/components/mobile/InstallSettingsButton";
import PushNotificationSettings from "@/components/dashboard/PushNotificationSettings";

interface UserSettingsFormProps {
  profile: {
    full_name?: string | null;
    phone?: string | null;
    role?: string | null;
    email_notifications?: Record<string, unknown> | null;
  } | null;
  user: {
    id: string;
    email?: string;
  };
}

// Asikko Pulse notification preference keys. Opt-out model: a missing key means
// the user is opted in, so the default toggle state is ON (checked).
const PULSE_PREFS: Array<{ key: string; label: string; description: string }> = [
  {
    key: "recommendations",
    label: "Personalized recommendations",
    description: "A weekly digest of events picked just for you, straight from KKo.",
  },
  {
    key: "organizer_updates",
    label: "Updates from organizers you follow",
    description: "Announcements and news from the organizers you've chosen to follow.",
  },
  {
    key: "new_event_alerts",
    label: "New events from organizers you follow",
    description: "Be first to know when an organizer you follow drops something new.",
  },
  {
    key: "saved_event_alerts",
    label: "Alerts for events you saved",
    description: "Price drops, selling-out warnings, and reminders for events you've saved.",
  },
  {
    key: "auto_follow_organizers",
    label: "Automatically follow organizers when I buy a ticket",
    description: "Keep up with the people behind the events you attend, effortlessly.",
  },
];

export default function UserSettingsForm({ profile, user }: UserSettingsFormProps) {
  const [activeTab, setActiveTab] = useState<"profile" | "details" | "security" | "notifications">("profile");
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteEmailInput, setDeleteEmailInput] = useState("");
  const [savingPrefs, setSavingPrefs] = useState(false);
  // Opt-out model: a pref is ON unless explicitly stored as false.
  const initialPrefs = (profile?.email_notifications ?? {}) as Record<string, unknown>;
  const [pulsePrefs, setPulsePrefs] = useState<Record<string, boolean>>(() => {
    const state: Record<string, boolean> = {};
    for (const { key } of PULSE_PREFS) {
      state[key] = initialPrefs[key] !== false;
    }
    return state;
  });
  const supabase = createClient();
  const router = useRouter();

  async function handlePrefsSubmit() {
    setSavingPrefs(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    // Merge our Pulse toggles into the existing email_notifications object so we
    // never clobber unrelated keys (e.g. price_drops, last_digest_sent_at).
    const merged: Record<string, unknown> = { ...initialPrefs, ...pulsePrefs };

    const { error } = await supabase
      .from("profiles")
      .update({ email_notifications: merged })
      .eq("id", user.id);

    if (error) {
      setErrorMessage(error.message);
    } else {
      setSuccessMessage("Notification preferences updated successfully!");
    }
    setSavingPrefs(false);
  }

  async function handleProfileSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    const formData = new FormData(e.currentTarget);
    const fullName = formData.get("fullName") as string;
    const phone = formData.get("phone") as string;

    const { error } = await supabase
      .from("profiles")
      .upsert({
        id: user.id,
        full_name: fullName,
        phone: phone,
        role: profile?.role || "user"
      });

    if (error) {
      setErrorMessage(error.message);
    } else {
      setSuccessMessage("Profile updated successfully!");
    }
    setLoading(false);
  }

  async function handlePasswordSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    const formData = new FormData(e.currentTarget);
    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setErrorMessage(error.message);
    } else {
      setSuccessMessage("Password updated successfully!");
      e.currentTarget.reset();
    }
    setLoading(false);
  }

  async function handleDeleteAccount() {
    if (deleteEmailInput.toLowerCase() !== (user.email || "").toLowerCase()) {
      setErrorMessage("Emails do not match.");
      return;
    }

    setLoading(true);
    const res = await fetch("/api/auth/delete-account", { method: "POST" });
    const data = await res.json();

    if (data.success) {
      router.push("/login");
      router.refresh();
    } else {
      setErrorMessage(data.error || "Failed to delete account.");
      setLoading(false);
      setShowDeleteModal(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
      {/* Navigation Sidebar */}
      <div className="lg:col-span-1 flex lg:flex-col gap-2 overflow-x-auto pb-2 lg:pb-0 scrollbar-none shrink-0">
        <button
          onClick={() => setActiveTab("profile")}
          className={`shrink-0 whitespace-nowrap lg:w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-left transition-all min-h-[44px] cursor-pointer ${
            activeTab === "profile"
              ? "bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/30"
              : "text-zinc-500 hover:text-zinc-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 border border-transparent font-medium"
          }`}
        >
          <User className="w-5 h-5 text-[#FF3D1F]" />
          <span>My Profile</span>
        </button>

        <button
          onClick={() => setActiveTab("details")}
          className={`shrink-0 whitespace-nowrap lg:w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-left transition-all min-h-[44px] cursor-pointer ${
            activeTab === "details"
              ? "bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/30"
              : "text-zinc-500 hover:text-zinc-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 border border-transparent font-medium"
          }`}
        >
          <Trash2 className="w-5 h-5 text-zinc-500" />
          <span>Account & Deletion</span>
        </button>

        <button
          onClick={() => setActiveTab("security")}
          className={`shrink-0 whitespace-nowrap lg:w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-left transition-all min-h-[44px] cursor-pointer ${
            activeTab === "security"
              ? "bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/30"
              : "text-zinc-500 hover:text-zinc-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 border border-transparent font-medium"
          }`}
        >
          <Shield className="w-5 h-5" />
          <span>Security</span>
        </button>

        <button
          onClick={() => setActiveTab("notifications")}
          className={`shrink-0 whitespace-nowrap lg:w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold text-left transition-all min-h-[44px] cursor-pointer ${
            activeTab === "notifications"
              ? "bg-[#FF3D1F]/10 text-[#FF3D1F] border border-[#FF3D1F]/30"
              : "text-zinc-500 hover:text-zinc-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 border border-transparent font-medium"
          }`}
        >
          <Bell className="w-5 h-5" />
          <span>Notifications</span>
        </button>
      </div>

      {/* Settings Form panel */}
      <div className="lg:col-span-3 space-y-6">
        {successMessage && (
          <div className="bg-bamboo-50 dark:bg-bamboo-950/40 border border-bamboo-200 dark:border-bamboo-800 rounded-xl p-4 flex items-center gap-2.5 text-sm text-bamboo-700 dark:text-bamboo-300 font-semibold shadow-sm">
            <CheckCircle className="w-5 h-5 text-[#3D6B4A]" />
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="bg-flame-50 dark:bg-flame-950/40 border border-flame-200 dark:border-flame-800 rounded-xl p-4 text-sm text-flame-600 dark:text-flame-400 font-semibold shadow-sm">
            {errorMessage}
          </div>
        )}

        {/* Tab 1: My Profile */}
        {activeTab === "profile" && (
          <div className="surface-card p-5 sm:p-7 bg-white dark:bg-[#16181A] border border-black/10 dark:border-white/10 text-zinc-900 dark:text-zinc-100 shadow-sm rounded-2xl">
            <h2 className="text-xl font-bold font-heading mb-6 flex items-center gap-2 border-b border-black/10 dark:border-white/10 pb-4 text-zinc-900 dark:text-white">
              <User className="w-5 h-5 text-[#FF3D1F]" /> Profile details
            </h2>

            <form onSubmit={handleProfileSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label htmlFor="fullName" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">Full Name</label>
                  <input
                    id="fullName"
                    name="fullName"
                    type="text"
                    defaultValue={profile?.full_name || ""}
                    placeholder="e.g. Adewale Chiroma"
                    className="w-full px-4 py-3 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#1A1A1A] text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#FF3D1F] transition-all text-sm font-medium"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="email" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">Account Email</label>
                  <input
                    id="email"
                    type="email"
                    disabled
                    value={user.email || ""}
                    className="w-full px-4 py-3 rounded-xl border border-black/10 dark:border-white/10 bg-zinc-100 dark:bg-white/[0.04] text-zinc-500 dark:text-zinc-400 outline-none text-sm cursor-not-allowed font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label htmlFor="phone" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">Phone Number</label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    defaultValue={profile?.phone || ""}
                    placeholder="e.g. +234 80 1234 5678"
                    className="w-full px-4 py-3 rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#1A1A1A] text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#FF3D1F] transition-all text-sm font-medium"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="country" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">Country / Region</label>
                  <input
                    id="country"
                    type="text"
                    defaultValue="Nigeria"
                    disabled
                    className="w-full px-4 py-3 rounded-xl border border-black/10 dark:border-white/10 bg-zinc-100 dark:bg-white/[0.04] text-zinc-500 dark:text-zinc-400 outline-none text-sm cursor-not-allowed font-medium"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-7 py-3.5 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#FF3D1F]/20 flex items-center gap-2 cursor-pointer touch-target"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Profile Changes
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Tab 2: Account details & Delete Account */}
        {activeTab === "details" && (
          <div className="surface-card p-5 sm:p-7 bg-white dark:bg-[#16181A] border border-black/10 dark:border-white/10 text-zinc-900 dark:text-zinc-100 shadow-sm rounded-2xl space-y-8">
            <div>
              <h2 className="text-xl font-bold font-heading mb-6 flex items-center gap-2 border-b border-black/10 dark:border-white/10 pb-4 text-zinc-900 dark:text-white">
                <User className="w-5 h-5 text-[#FF3D1F]" /> Account details
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <p className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Account ID</p>
                  <p className="text-sm font-mono text-zinc-900 dark:text-white font-semibold mt-1">{user.id}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400 font-bold uppercase tracking-wider">Default Role</p>
                  <p className="text-sm text-zinc-900 dark:text-white font-bold capitalize mt-1">{profile?.role || "User"}</p>
                </div>
              </div>
            </div>

            <InstallSettingsButton />

            <div className="border-t border-[#FF3D1F]/20 pt-6">
              <h3 className="text-lg font-bold text-[#FF3D1F] mb-2 flex items-center gap-2">
                <Trash2 className="w-5 h-5" /> Danger Zone
              </h3>
              <p className="text-zinc-600 dark:text-zinc-400 text-sm mb-4">
                Permanently delete your ASIKKO account and all related booking/ticket records. This action cannot be undone.
              </p>
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                className="px-6 py-3 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-xs uppercase tracking-wider shadow-md transition-all cursor-pointer flex items-center gap-2 touch-target"
              >
                <Trash2 className="w-4 h-4" /> Delete ASIKKO Account
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Security (Reset Password) */}
        {activeTab === "security" && (
          <div className="surface-card p-5 sm:p-7 bg-white dark:bg-[#16181A] border border-black/10 dark:border-white/10 text-zinc-900 dark:text-zinc-100 shadow-sm rounded-2xl">
            <h2 className="text-xl font-bold font-heading mb-6 flex items-center gap-2 border-b border-black/10 dark:border-white/10 pb-4 text-zinc-900 dark:text-white">
              <Shield className="w-5 h-5 text-[#FF3D1F]" /> Security Settings
            </h2>

            <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wide">New Password</label>
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    className="w-full bg-white dark:bg-[#1A1A1A] border border-black/15 dark:border-white/15 rounded-xl pl-4 pr-12 py-3 focus:outline-none focus:ring-2 focus:ring-[#FF3D1F] transition-colors text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wide">Confirm New Password</label>
                <div className="relative">
                  <input
                    name="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    className="w-full bg-white dark:bg-[#1A1A1A] border border-black/15 dark:border-white/15 rounded-xl pl-4 pr-12 py-3 focus:outline-none focus:ring-2 focus:ring-[#FF3D1F] transition-colors text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer mt-4 touch-target"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Update Security Password
              </button>
            </form>
          </div>
        )}

        {/* Tab 4: Notifications */}
        {activeTab === "notifications" && (
          <div className="surface-card p-5 sm:p-7 bg-white dark:bg-[#16181A] border border-black/10 dark:border-white/10 text-zinc-900 dark:text-zinc-100 shadow-sm rounded-2xl">
            <h2 className="text-xl font-bold font-heading mb-6 flex items-center gap-2 border-b border-black/10 dark:border-white/10 pb-4 text-zinc-900 dark:text-white">
              <Bell className="w-5 h-5 text-[#FF3D1F]" /> Notifications Settings
            </h2>

            <div className="space-y-4">
              <label className="flex items-start gap-3 p-3 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer">
                <input type="checkbox" defaultChecked className="mt-1 w-4 h-4 rounded text-flame-600 border-zinc-300 focus:ring-flame-500" />
                <div>
                  <p className="font-bold text-sm text-zinc-900 dark:text-white">Email ticket purchase confirmations</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Receive an email immediately after buying tickets to an event.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer">
                <input type="checkbox" defaultChecked className="mt-1 w-4 h-4 rounded text-flame-600 border-zinc-300 focus:ring-flame-500" />
                <div>
                  <p className="font-bold text-sm text-zinc-900 dark:text-white">Event updates & notices</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Get announcements from event organizers for tickets you hold.</p>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer">
                <input type="checkbox" className="mt-1 w-4 h-4 rounded text-flame-600 border-zinc-300 focus:ring-flame-500" />
                <div>
                  <p className="font-bold text-sm text-zinc-900 dark:text-white">General promotion bulletins</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Stay informed about new event discovery recommendations.</p>
                </div>
              </label>
            </div>

            {/* Asikko Pulse — granular discovery preferences */}
            <div className="mt-8 border-t border-black/10 dark:border-white/10 pt-6">
              <h3 className="text-lg font-bold font-heading text-zinc-900 dark:text-white flex items-center gap-2">
                <span className="text-[#FF3D1F]">Asikko Pulse</span>
              </h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 mb-4">
                Choose exactly what lands in your inbox. We&apos;ll only reach out about the
                moments that matter to you — never more.
              </p>

              <div className="space-y-4">
                {PULSE_PREFS.map(({ key, label, description }) => (
                  <label
                    key={key}
                    className="flex items-start gap-3 p-3 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-all cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={pulsePrefs[key]}
                      onChange={(e) =>
                        setPulsePrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="mt-1 w-4 h-4 rounded text-flame-600 border-zinc-300 focus:ring-flame-500"
                    />
                    <div>
                      <p className="font-bold text-sm text-zinc-900 dark:text-white">{label}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{description}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex justify-end pt-6">
                <button
                  type="button"
                  onClick={handlePrefsSubmit}
                  disabled={savingPrefs}
                  className="px-7 py-3.5 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#FF3D1F]/20 flex items-center gap-2 cursor-pointer touch-target"
                >
                  {savingPrefs && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Notification Preferences
                </button>
              </div>
            </div>

            {/* PWA Phase 3 — push notifications + quiet hours */}
            <PushNotificationSettings variant="attendee" />
          </div>
        )}
      </div>

      {/* Delete Account Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="modal-panel bg-white dark:bg-[#16181A] rounded-2xl max-w-md w-full p-6 border border-zinc-200 dark:border-white/10 shadow-2xl relative animate-in fade-in zoom-in duration-200 text-zinc-900 dark:text-white">
            <h3 className="text-xl font-bold text-[#FF3D1F] mb-2">Delete ASIKKO Account?</h3>
            <p className="text-zinc-600 dark:text-zinc-400 text-sm mb-4">
              This action is permanent and irreversible. Please type your account email <strong className="text-zinc-900 dark:text-white">{user.email || ""}</strong> below to confirm.
            </p>
            <input
              type="email"
              value={deleteEmailInput}
              onChange={(e) => setDeleteEmailInput(e.target.value)}
              placeholder={user.email || ""}
              className="w-full px-4 py-3 rounded-xl border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#1A1A1A] outline-none focus:ring-2 focus:ring-[#FF3D1F] text-zinc-900 dark:text-white text-sm mb-6 font-semibold"
            />
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-3 rounded-xl bg-zinc-100 dark:bg-white/10 hover:bg-zinc-200 dark:hover:bg-white/15 text-zinc-800 dark:text-white font-bold text-sm transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={loading || deleteEmailInput.toLowerCase() !== (user.email || "").toLowerCase()}
                className="flex-1 py-3 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
