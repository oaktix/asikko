"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function DuplicateEventButton({
  eventId,
  eventTitle,
}: {
  eventId: string;
  eventTitle: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const duplicate = async () => {
    if (!window.confirm(`Duplicate "${eventTitle}"? A draft copy will be created with dates and sales reset.`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/organizer/events/${eventId}/duplicate`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn't duplicate event");
      toast.success("Event duplicated", {
        description: `${json.event.title} was created as a draft.`,
      });
      router.push(`/organizer/events/${json.event.id}/edit`);
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      onClick={duplicate}
      disabled={busy}
      className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-indigo-600/10 border border-white/10 hover:border-indigo-500/30 hover:text-indigo-400 transition-all text-sm font-bold text-zinc-300 flex items-center justify-center gap-1.5 w-full sm:w-auto disabled:opacity-50"
    >
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
      Duplicate
    </button>
  );
}