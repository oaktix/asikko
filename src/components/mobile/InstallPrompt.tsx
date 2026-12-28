"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { isQuietRoute } from "./quietRoutes";
import { Download, X } from "lucide-react";
import Button from "@/components/ui/Button";
import { useInstallPrompt } from "./hooks/useInstallPrompt";
import {
  detectInstallPlatform,
  InstallInstructionsSheet,
} from "./installInstructions";

/**
 * Branded "Install Asikko" prompt. Shows on EVERY visit while the user is NOT
 * already running the installed app (standalone). Dismissal is session-only, so
 * it returns next visit.
 *
 * - Android / desktop Chromium with a captured `beforeinstallprompt`: the
 *   Install button fires the native prompt.
 * - iOS Safari (no `beforeinstallprompt`) and any browser where the native
 *   prompt isn't currently available: the Install button opens the shared
 *   platform-specific instructions sheet (same flow as the Settings button).
 *
 * Renders nothing only when already installed (standalone) or dismissed this
 * session.
 */
export default function InstallPrompt() {
  const { canInstall, promptInstall, isStandalone, isIOS, dismissed, dismiss } =
    useInstallPrompt();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pathname = usePathname();

  // Only hide when already installed or dismissed for this session.
  if (isStandalone || dismissed || isQuietRoute(pathname)) return null;

  const platform = detectInstallPlatform(isIOS);

  const handleInstall = async () => {
    // Native prompt available (Android / desktop Chromium) → fire it.
    if (canInstall) {
      setBusy(true);
      const accepted = await promptInstall();
      setBusy(false);
      if (accepted) dismiss();
      return;
    }
    // No native prompt (iOS always; others when throttled) → manual steps.
    setSheetOpen(true);
  };

  return (
    <>
      <div className="fixed inset-x-0 bottom-[calc(4.5rem+var(--safe-bottom,0px))] z-40 flex justify-center px-4 sm:bottom-4">
        <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-[#E0DAD0] bg-[#F5F0E8] p-4 shadow-xl dark:border-white/10 dark:bg-zinc-950">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-flame-500/10 text-flame-500">
            <Download className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Install Asikko
            </p>
            <p className="text-xs text-zinc-500">
              Add it to your {platform === "desktop" ? "desktop" : "home screen"}{" "}
              for instant access to your tickets — even offline.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" variant="flame" loading={busy} onClick={handleInstall}>
              Install
            </Button>
            <button
              type="button"
              aria-label="Dismiss install prompt"
              onClick={dismiss}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-black/[0.04] hover:text-zinc-600 dark:hover:bg-white/[0.06]"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>

      <InstallInstructionsSheet
        platform={platform}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onDone={dismiss}
      />
    </>
  );
}
