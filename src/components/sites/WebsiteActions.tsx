"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";

const quiet = "min-h-11 rounded-full px-4 text-xs font-bold text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-50";

/** Take a website offline, or delete what's on it. */
export default function WebsiteActions(p: { eventId: string; title: string; live: boolean; paid: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const send = async (method: "PATCH" | "DELETE", done: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/organizer/sites", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_id: p.eventId, action: method === "PATCH" ? "unpublish" : undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(done);
      setConfirming(false);
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {p.live && <button type="button" disabled={busy} onClick={() => void send("PATCH", "Website taken offline")} className={quiet}>Unpublish</button>}
      <button type="button" disabled={busy} onClick={() => setConfirming(true)} className={quiet}>Delete</button>
      <Modal open={confirming} onClose={() => setConfirming(false)} title="Delete this website?">
        <div className="space-y-5 text-zinc-900 dark:text-white">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            {p.paid
              ? `The website for ${p.title} goes offline and everything you wrote on it is erased. Your payment, address and remaining time are kept, so you can build a new one.`
              : `Everything you wrote on the website for ${p.title} is erased. The event itself isn't affected.`}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={() => void send("DELETE", "Website deleted")} className="min-h-12 flex-1 rounded-xl bg-[#FF3D1F] px-5 font-bold text-white disabled:opacity-60">
              {busy ? "Deleting…" : "Delete website"}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="min-h-12 flex-1 rounded-xl border border-zinc-300 px-5 font-bold dark:border-white/15">Keep it</button>
          </div>
        </div>
      </Modal>
    </>
  );
}
