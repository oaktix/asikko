"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Megaphone, Send, Loader2 } from "lucide-react";

interface EventOption {
  id: string;
  title: string;
}

interface UpdateComposerProps {
  events: EventOption[];
  followerCount: number;
}

const TITLE_MAX = 160;
const BODY_MAX = 5000;

export default function UpdateComposer({ events, followerCount }: UpdateComposerProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [eventId, setEventId] = useState("");
  const [sending, setSending] = useState(false);

  const canSubmit = title.trim().length > 0 && body.trim().length > 0 && !sending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast.error("Add a title and a message before sending.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/organizer/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          eventId: eventId || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send update");

      const reached = typeof data.recipients === "number" ? data.recipients : null;
      toast.success(
        reached !== null && reached > 0
          ? `Update sent to ${reached.toLocaleString()} follower${reached === 1 ? "" : "s"}`
          : "Update sent to your followers"
      );

      setTitle("");
      setBody("");
      setEventId("");
      router.refresh();
    } catch (err: unknown) {
      toast.error((err as Error).message || "Something went wrong while sending.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="glass-card p-6 bg-white dark:bg-zinc-900 border border-[#80B0EC] dark:border-white/10 rounded-2xl">
      <div className="flex items-center gap-2 mb-1">
        <Megaphone className="w-5 h-5 text-[#0249E1]" />
        <h2 className="text-xl font-bold font-heading">Post an Update</h2>
      </div>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-5">
        {followerCount > 0 ? (
          <>
            Reaches your{" "}
            <span className="font-bold text-zinc-700 dark:text-zinc-200">
              {followerCount.toLocaleString()}
            </span>{" "}
            follower{followerCount === 1 ? "" : "s"} by email and in their inbox.
          </>
        ) : (
          <>Share news with your followers — they&apos;ll get it by email and in their inbox.</>
        )}
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wide">
            Title
          </label>
          <input
            type="text"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="We just dropped early-bird tickets…"
            className="w-full mt-1 bg-zinc-50 dark:bg-white/5 border border-[#80B0EC] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-[#0249E1] transition-colors text-sm placeholder:text-zinc-400"
          />
          <div className="mt-1 text-right text-[10px] text-zinc-400">
            {title.length}/{TITLE_MAX}
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wide">
            Message
          </label>
          <textarea
            value={body}
            rows={6}
            maxLength={BODY_MAX}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write what your followers should know…"
            className="w-full mt-1 bg-zinc-50 dark:bg-white/5 border border-[#80B0EC] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-[#0249E1] transition-colors text-sm placeholder:text-zinc-400 min-h-[140px]"
          />
        </div>

        {events.length > 0 && (
          <div>
            <label className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wide">
              Link an event{" "}
              <span className="font-medium normal-case text-zinc-400">(optional)</span>
            </label>
            <select
              title="Link an event"
              aria-label="Link an event"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="w-full mt-1 bg-zinc-50 dark:bg-white/5 border border-[#80B0EC] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-[#0249E1] transition-colors text-sm text-zinc-700 dark:text-zinc-300"
            >
              <option value="">No linked event</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full py-3.5 rounded-xl bg-[#0249E1] hover:bg-[#EE3D5A] text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#0249E1]/20 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {sending ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" /> Sending…
            </>
          ) : (
            <>
              <Send className="w-4 h-4" /> Send to Followers
            </>
          )}
        </button>
      </form>
    </div>
  );
}
