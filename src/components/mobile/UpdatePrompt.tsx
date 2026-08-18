"use client";

import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import Button from "@/components/ui/Button";
import { onUpdateAvailable } from "@/lib/mobile/pwa/update-manager";

/**
 * "A new version of Asikko is available" prompt. Wired to the update-manager,
 * which already suppresses prompts while a check-in session is active
 * (`setCheckInActive`). Renders nothing until an update is ready.
 */
export default function UpdatePrompt() {
  const [apply, setApply] = useState<(() => Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const unsub = onUpdateAvailable((applyFn) => {
      // Store the apply fn (wrapped so React doesn't call it as an updater).
      setApply(() => applyFn);
      setDismissed(false);
    });
    return unsub;
  }, []);

  if (!apply || dismissed) return null;

  return (
    <div className="fixed inset-x-0 bottom-[calc(1rem+var(--safe-bottom,0px))] z-50 flex justify-center px-4">
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl border border-[#80B0EC] bg-[#F5F0E8] p-4 shadow-xl dark:border-white/10 dark:bg-zinc-950">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500">
          <Sparkles className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            A new version of Asikko is available
          </p>
          <p className="text-xs text-zinc-500">Update now for the latest fixes.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            variant="flame"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await apply();
            }}
          >
            Update
          </Button>
          <button
            type="button"
            aria-label="Update later"
            onClick={() => setDismissed(true)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-black/[0.04] hover:text-zinc-600 dark:hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
