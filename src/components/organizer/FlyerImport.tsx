"use client";

import { useRef, useState } from "react";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import type { FlyerDetails } from "@/lib/ai/flyer";

/** Shrink big phone photos before upload; the model doesn't need more detail. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.88),
  );
}

export default function FlyerImport({
  onApply,
  onSkip,
}: {
  onApply: (details: FlyerDetails, file: File) => void;
  onSkip: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[] | null>(null);

  const read = async (file: File) => {
    setBusy(true);
    setError(null);
    setNotes(null);
    try {
      let image: Blob;
      try {
        image = await shrink(file);
      } catch {
        throw new Error("We couldn't open that image. Use a JPG, PNG or WEBP.");
      }
      const body = new FormData();
      body.append("flyer", image, "flyer.jpg");
      const res = await fetch("/api/organizer/events/extract-flyer", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "We couldn't read that flyer.");

      const d = data.details as FlyerDetails;
      const missing = [
        !d.title && "No event title found.",
        !d.start_date && "No start date found.",
        !d.end_date && "No end time found. You'll need to add one.",
        !d.is_virtual && !d.venue_name && "No venue found.",
        d.ticket_types.length === 0 && "No ticket prices found.",
      ].filter((s): s is string => Boolean(s));
      onApply(d, file);
      setNotes([...missing, ...d.notes]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="mb-6 rounded-2xl border border-flame-500/30 bg-flame-500/[0.06] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-flame-500" aria-hidden /> Have a flyer? (optional)
          </p>
          <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
            Upload it and AI will fill in the form. You check everything before publishing.
          </p>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Upload event flyer"
          tabIndex={-1}
          onChange={(e) => e.target.files?.[0] && void read(e.target.files[0])}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="press flex min-h-11 items-center justify-center gap-2 rounded-xl bg-flame-500 px-5 text-sm font-bold text-white disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {busy ? "Reading flyer..." : notes ? "Try another" : "Upload flyer"}
        </button>
        {!busy && (
          <button
            type="button"
            onClick={onSkip}
            className="min-h-11 px-3 text-sm font-bold text-zinc-600 underline dark:text-zinc-300"
          >
            {notes ? "Hide" : "Skip, I'll type it in"}
          </button>
        )}
      </div>
      <div aria-live="polite">
        {error && <p className="mt-3 text-sm font-semibold text-flame-600 dark:text-flame-400">{error}</p>}
        {notes && (
          <div className="mt-3 rounded-xl bg-white p-3 text-xs text-zinc-700 dark:bg-white/5 dark:text-zinc-300">
            <p className="font-bold">Details added. Please check every step.</p>
            {notes.length > 0 && (
              <ul className="mt-2 space-y-1">
                {notes.map((n, i) => (
                  <li key={i} className="flex gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden /> {n}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
