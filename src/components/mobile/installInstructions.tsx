"use client";

import { Share, Plus, MoreVertical, Download } from "lucide-react";
import Button from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

/**
 * Shared "Add to Home Screen / Install" flow used by BOTH the every-visit
 * InstallPrompt and the permanent Install button in Settings, so the two never
 * drift apart. Platform-aware manual steps shown when no native
 * `beforeinstallprompt` is available (iOS always; others when throttled).
 */

export type InstallPlatform = "ios" | "android" | "desktop";

export function detectInstallPlatform(isIOS: boolean): InstallPlatform {
  if (isIOS) return "ios";
  if (typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent)) {
    return "android";
  }
  return "desktop";
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-sm font-bold text-indigo-500">
        {n}
      </span>
      <p className="text-sm text-zinc-700 dark:text-zinc-200">{children}</p>
    </li>
  );
}

export function InstallInstructionsSheet({
  platform,
  open,
  onOpenChange,
  onDone,
}: {
  platform: InstallPlatform;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called when the user taps "Got it" (after the sheet closes). */
  onDone?: () => void;
}) {
  const title =
    platform === "ios"
      ? "Add Asikko to your Home Screen"
      : platform === "android"
        ? "Install Asikko on Android"
        : "Install Asikko on your computer";

  const description =
    platform === "ios"
      ? "iOS installs apps straight from Safari — it only takes two taps."
      : platform === "android"
        ? "Add Asikko to your home screen from the browser menu."
        : "Install Asikko as a desktop app from your browser.";

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
    >
      <ol className="space-y-4">
        {platform === "ios" && (
          <>
            <Step n={1}>
              Tap the{" "}
              <Share className="inline h-4 w-4 -translate-y-0.5 text-indigo-500" aria-label="Share" />{" "}
              <span className="font-bold">Share</span> button in Safari&apos;s
              toolbar.
            </Step>
            <Step n={2}>
              Scroll down and choose{" "}
              <Plus className="inline h-4 w-4 -translate-y-0.5 text-indigo-500" aria-hidden />{" "}
              <span className="font-bold">Add to Home Screen</span>, then tap{" "}
              <span className="font-bold">Add</span>.
            </Step>
          </>
        )}

        {platform === "android" && (
          <>
            <Step n={1}>
              Tap the{" "}
              <MoreVertical className="inline h-4 w-4 -translate-y-0.5 text-indigo-500" aria-label="Menu" />{" "}
              <span className="font-bold">menu</span> in the top-right of your
              browser.
            </Step>
            <Step n={2}>
              Choose <span className="font-bold">Install app</span> (or{" "}
              <span className="font-bold">Add to Home screen</span>), then
              confirm.
            </Step>
          </>
        )}

        {platform === "desktop" && (
          <>
            <Step n={1}>
              Click the{" "}
              <Download className="inline h-4 w-4 -translate-y-0.5 text-indigo-500" aria-hidden />{" "}
              <span className="font-bold">install icon</span> in the address bar
              (right side), or open the browser{" "}
              <MoreVertical className="inline h-4 w-4 -translate-y-0.5 text-indigo-500" aria-label="Menu" />{" "}
              <span className="font-bold">menu</span>.
            </Step>
            <Step n={2}>
              Choose <span className="font-bold">Install Asikko…</span>, then
              click <span className="font-bold">Install</span>.
            </Step>
          </>
        )}
      </ol>
      <div className="mt-6">
        <Button
          variant="flame"
          className="w-full"
          onClick={() => {
            onOpenChange(false);
            onDone?.();
          }}
        >
          Got it
        </Button>
      </div>
    </Sheet>
  );
}
