"use client";

import { useState } from "react";
import { Download, CheckCircle, Smartphone } from "lucide-react";
import { useInstallPrompt } from "./hooks/useInstallPrompt";
import {
  detectInstallPlatform,
  InstallInstructionsSheet,
} from "./installInstructions";

/**
 * Permanent "Install Asikko" control for settings pages. Uses the SAME flow as
 * the every-visit InstallPrompt: fires the native prompt on Chromium when
 * available, otherwise opens the shared platform-specific install instructions
 * (iOS / Android / desktop). Shows an installed state when running standalone.
 * Matches the existing settings styling (white card, indigo accent).
 */
export default function InstallSettingsButton() {
  const { canInstall, promptInstall, isStandalone, isIOS } = useInstallPrompt();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const platform = detectInstallPlatform(isIOS);

  const handleInstall = async () => {
    // Native prompt available (Android / desktop Chromium) → fire it.
    if (canInstall) {
      setBusy(true);
      await promptInstall();
      setBusy(false);
      return;
    }
    // No native prompt (iOS always; others when throttled) → manual steps.
    setSheetOpen(true);
  };

  return (
    <div className="border-t border-[#E0DAD0] pt-6">
      <h3 className="text-lg font-bold font-heading text-zinc-800 mb-2 flex items-center gap-2">
        <Smartphone className="w-5 h-5 text-indigo-500" /> Install Asikko
      </h3>
      <p className="text-zinc-500 text-sm mb-4">
        Add Asikko to your {platform === "desktop" ? "desktop" : "home screen"}{" "}
        for instant access to your tickets — even when you&apos;re offline.
      </p>

      {isStandalone ? (
        <span className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-green-50 border border-green-200 text-green-700 font-bold text-sm">
          <CheckCircle className="w-4 h-4 text-green-500" /> Asikko Installed
        </span>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={handleInstall}
          className="px-5 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm shadow-md transition-all cursor-pointer flex items-center gap-2"
        >
          <Download className="w-4 h-4" /> Install Asikko
        </button>
      )}

      <InstallInstructionsSheet
        platform={platform}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      />
    </div>
  );
}
