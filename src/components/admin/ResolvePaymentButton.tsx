"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function ResolvePaymentButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const resolve = async () => {
    if (!confirm("Have you refunded or sorted out this payment? It will leave this list.")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/payment-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message || "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" disabled={busy} onClick={() => void resolve()} className="min-h-11 rounded-full border border-black/15 px-4 text-xs font-semibold disabled:opacity-50 dark:border-white/15">
      {busy ? "Saving…" : "Mark as sorted"}
    </button>
  );
}
