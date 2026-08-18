"use client";

import { useEffect, useState } from "react";
import { Link2, Check, Copy, Users } from "lucide-react";
import { toast } from "sonner";

export default function RiderLinkPanel({
  planId,
  initiallyEnabled,
  eventTitle,
}: {
  planId: string;
  initiallyEnabled: boolean;
  eventTitle: string;
}) {
  const [enabled, setEnabled] = useState(initiallyEnabled);
  const [token, setToken] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initiallyEnabled) {
      fetch(`/api/flexpay/${planId}/rider-link`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.url && d?.token) {
            setToken(d.token);
            setUrl(d.url);
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId]);

  const toggle = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/flexpay/${planId}/rider-link`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Couldn't update rider link");
        return;
      }
      setEnabled(json.enabled);
      setToken(json.token ?? null);
      setUrl(json.url ?? null);
      if (json.enabled) toast.success("Rider link is on — share it with anyone to help you pay.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy — please copy manually.");
    }
  };

  return (
    <div className="rounded-xl border border-dashed border-orange-300 dark:border-orange-500/40 bg-orange-50/60 dark:bg-orange-500/5 p-3 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-2">
          <Users className="w-4 h-4 text-orange-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-xs font-bold text-zinc-800 dark:text-zinc-100">Let someone help you pay</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Generate a link to share with family or friends. They don&apos;t need an Asikko account.
            </p>
          </div>
        </div>
        <button
          onClick={toggle}
          disabled={busy}
          aria-pressed={enabled}
          className={`shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${
            enabled ? "bg-orange-500" : "bg-zinc-300 dark:bg-zinc-700"
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
              enabled ? "translate-x-[22px]" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {enabled && url && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
              className="flex-1 min-w-0 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 text-[11px] text-zinc-600 dark:text-zinc-300 focus:outline-none"
            />
            <button
              onClick={copy}
              className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-orange-500 text-white text-xs font-bold hover:bg-orange-600"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="text-[10px] text-zinc-400 flex items-center gap-1">
            <Link2 className="w-3 h-3" /> Anyone with this link can contribute to {eventTitle}.
          </p>
        </div>
      )}
    </div>
  );
}