"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Megaphone,
  Send,
  Bell,
  Inbox,
  Mail,
  Users,
  Ticket,
  UserCheck,
  Loader2,
  AlertTriangle,
  MoonStar,
} from "lucide-react";
import { toast } from "sonner";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { cn } from "@/lib/utils";

export interface BroadcastEvent {
  id: string;
  title: string;
  start_date: string | null;
}

type Channel = "push" | "in_app" | "email";
type AudienceType = "all" | "event" | "test";

const TITLE_MAX = 80;
const BODY_MAX = 300;

const CHANNEL_META: { value: Channel; label: string; icon: React.ElementType }[] =
  [
    { value: "push", label: "Push", icon: Bell },
    { value: "in_app", label: "In-app", icon: Inbox },
    { value: "email", label: "Email", icon: Mail },
  ];

const AUDIENCE_META: {
  value: AudienceType;
  label: string;
  description: string;
  icon: React.ElementType;
}[] = [
  {
    value: "all",
    label: "All users",
    description: "Every registered account",
    icon: Users,
  },
  {
    value: "event",
    label: "Event attendees",
    description: "Holders of a live ticket",
    icon: Ticket,
  },
  {
    value: "test",
    label: "Just me (test)",
    description: "Only this admin account",
    icon: UserCheck,
  },
];

export default function AdminBroadcastForm({
  events,
}: {
  events: BroadcastEvent[];
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [channels, setChannels] = useState<Channel[]>(["push", "in_app"]);
  const [audience, setAudience] = useState<AudienceType>("all");
  const [eventId, setEventId] = useState("");

  // Recipient-count preview (dry run). Only the network-resolved audiences
  // ("all"/"event") use this state; "test" and the no-event case are derived
  // below to avoid synchronous setState inside the effect.
  const [fetchedPreview, setFetchedPreview] = useState<{
    count: number;
    truncated: boolean;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [testSending, setTestSending] = useState(false);

  const previewSeq = useRef(0);

  const toggleChannel = (c: Channel) => {
    setChannels((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
    );
  };

  const buildPayload = useCallback(
    (
      overrideAudience?: { type: AudienceType; eventId?: string },
      dryRun = false
    ) => ({
      title: title.trim(),
      body: body.trim(),
      link: link.trim() || undefined,
      channels,
      audience: overrideAudience ?? {
        type: audience,
        ...(audience === "event" ? { eventId } : {}),
      },
      dryRun,
    }),
    [title, body, link, channels, audience, eventId]
  );

  // ── Live recipient-count preview (dry run) when the audience changes ──
  // Only fires for the network-resolved audiences. "test" (always 1) and the
  // "event with no event selected" case are derived synchronously below.
  useEffect(() => {
    if (audience === "test") return;
    if (audience === "event" && !eventId) return;

    const seq = ++previewSeq.current;
    const t = setTimeout(async () => {
      if (seq !== previewSeq.current) return;
      setPreviewLoading(true);
      try {
        const res = await fetch("/api/admin/broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            // Title/body are required server-side; the preview only needs the
            // audience resolved, so send placeholders if empty.
            title: title.trim() || "(preview)",
            body: body.trim() || "(preview)",
            channels: channels.length ? channels : ["push", "in_app"],
            audience: {
              type: audience,
              ...(audience === "event" ? { eventId } : {}),
            },
            dryRun: true,
          }),
        });
        const data = await res.json();
        if (seq !== previewSeq.current) return; // stale response
        if (res.ok) {
          setFetchedPreview({
            count: data.recipientCount ?? 0,
            truncated: data.truncated === true,
          });
        } else {
          setFetchedPreview(null);
        }
      } catch {
        if (seq === previewSeq.current) setFetchedPreview(null);
      } finally {
        if (seq === previewSeq.current) setPreviewLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
    // We intentionally exclude title/body — preview should not re-fetch as the
    // admin types the message; it depends only on audience selection + channels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience, eventId, channels]);

  // Derived preview: "test" is always exactly the admin; an "event" audience
  // with no event chosen has no resolvable count yet.
  const preview =
    audience === "test"
      ? { count: 1, truncated: false }
      : audience === "event" && !eventId
        ? null
        : fetchedPreview;

  // Loading only applies to the network-resolved audiences.
  const showPreviewLoading =
    previewLoading && audience !== "test" && !(audience === "event" && !eventId);

  const contentValid = title.trim().length > 0 && body.trim().length > 0;
  const audienceValid = audience !== "event" || !!eventId;
  const canSend = contentValid && audienceValid && channels.length > 0;

  // ── Send test to me ──
  const sendTest = async () => {
    if (!contentValid) {
      toast.error("Add a title and message first.");
      return;
    }
    if (channels.length === 0) {
      toast.error("Pick at least one channel.");
      return;
    }
    setTestSending(true);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload({ type: "test" })),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send test");
      toast.success("Test sent — check this device.");
    } catch (err) {
      toast.error((err as Error).message || "Failed to send test.");
    } finally {
      setTestSending(false);
    }
  };

  // ── Send the real broadcast (after confirm) ──
  const sendBroadcast = async () => {
    setSending(true);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send broadcast");
      toast.success(
        `Broadcast sent to ${Number(data.sent ?? 0).toLocaleString()} ${
          data.sent === 1 ? "person" : "people"
        }.${data.truncated ? " (Audience was capped.)" : ""}`
      );
      setConfirmOpen(false);
      // Reset the message; keep audience/channel selection for convenience.
      setTitle("");
      setBody("");
      setLink("");
    } catch (err) {
      toast.error((err as Error).message || "Failed to send broadcast.");
    } finally {
      setSending(false);
    }
  };

  const audienceLabel =
    AUDIENCE_META.find((a) => a.value === audience)?.label ?? audience;
  const selectedEvent = events.find((e) => e.id === eventId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
      {/* ── Composer ── */}
      <div className="lg:col-span-3">
        <div className="bg-white border border-[#E0DAD0] shadow-sm rounded-2xl p-6 space-y-5">
          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-500 uppercase tracking-wide">
              Title *
            </label>
            <input
              type="text"
              value={title}
              maxLength={TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. New events just dropped in Lagos"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E0DAD0] text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
            />
            <p className="text-[10px] text-zinc-400 text-right">
              {title.length}/{TITLE_MAX}
            </p>
          </div>

          {/* Body */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-500 uppercase tracking-wide">
              Message *
            </label>
            <textarea
              value={body}
              maxLength={BODY_MAX}
              rows={4}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Keep it short — this is the push + in-app body."
              className="w-full px-3.5 py-3 rounded-xl border border-[#E0DAD0] text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all resize-none leading-relaxed"
            />
            <p className="text-[10px] text-zinc-400 text-right">
              {body.length}/{BODY_MAX}
            </p>
          </div>

          {/* Link */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-zinc-500 uppercase tracking-wide">
              Link <span className="text-zinc-400 normal-case font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="/events  or  https://asikko.com/events"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E0DAD0] text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
            />
          </div>

          {/* Channels */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-zinc-500 uppercase tracking-wide">
              Channels
            </label>
            <div className="flex flex-wrap gap-2">
              {CHANNEL_META.map((c) => {
                const active = channels.includes(c.value);
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => toggleChannel(c.value)}
                    className={cn(
                      "flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-bold transition-all",
                      active
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-[#E0DAD0] bg-white text-zinc-500 hover:border-zinc-300"
                    )}
                  >
                    <c.icon className="w-4 h-4" />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audience */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-zinc-500 uppercase tracking-wide">
              Audience
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {AUDIENCE_META.map((a) => {
                const active = audience === a.value;
                return (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => setAudience(a.value)}
                    className={cn(
                      "flex items-start gap-2 px-3 py-2.5 rounded-xl border text-left transition-all",
                      active
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : "border-[#E0DAD0] bg-white text-zinc-600 hover:border-zinc-300"
                    )}
                  >
                    <a.icon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>
                      <span className="block text-xs font-bold leading-none">
                        {a.label}
                      </span>
                      <span className="block text-[10px] text-zinc-400 mt-1 leading-none">
                        {a.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {audience === "event" && (
              <select
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="w-full mt-2 px-3.5 py-2.5 rounded-xl border border-[#E0DAD0] text-sm bg-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
              >
                <option value="">Select an event…</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                    {e.start_date
                      ? ` — ${new Date(e.start_date).toLocaleDateString("en-NG", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}`
                      : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Recipient preview */}
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <Users className="w-4 h-4 text-indigo-400" />
            {showPreviewLoading ? (
              <span className="flex items-center gap-1.5 text-zinc-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Resolving recipients…
              </span>
            ) : preview ? (
              <span>
                <strong className="text-zinc-700">
                  ≈ {preview.count.toLocaleString()}
                </strong>{" "}
                recipient{preview.count === 1 ? "" : "s"}
                {preview.truncated && (
                  <span className="text-amber-600 font-semibold">
                    {" "}
                    (capped — audience exceeds the send limit)
                  </span>
                )}
              </span>
            ) : audience === "event" && !eventId ? (
              <span className="text-zinc-400">Select an event to preview.</span>
            ) : (
              <span className="text-zinc-400">—</span>
            )}
          </div>

          {/* Quiet-hours note */}
          <div className="flex items-start gap-2 p-3 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-indigo-700">
            <MoonStar className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <p>
              Non-urgent push is held during each recipient&apos;s quiet hours
              (email and in-app still deliver). Push only reaches users who have
              enabled notifications on a device.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={sendTest}
              loading={testSending}
              className="flex-1"
            >
              <UserCheck className="w-4 h-4" /> Send test to me
            </Button>
            <Button
              type="button"
              variant="flame"
              onClick={() => setConfirmOpen(true)}
              disabled={!canSend || testSending}
              className="flex-1"
            >
              <Send className="w-4 h-4" /> Send broadcast
            </Button>
          </div>
        </div>
      </div>

      {/* ── Preview card ── */}
      <div className="lg:col-span-2">
        <div className="bg-white border border-[#E0DAD0] shadow-sm rounded-2xl p-5 space-y-3">
          <h3 className="font-bold text-zinc-900 text-sm flex items-center gap-2">
            <Bell className="w-4 h-4 text-indigo-500" /> Notification preview
          </h3>
          <div className="rounded-xl border border-[#E0DAD0] bg-zinc-50 p-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500 flex items-center justify-center flex-shrink-0">
                <Megaphone className="w-4.5 h-4.5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-zinc-800 break-words">
                  {title.trim() || "Your title here"}
                </p>
                <p className="text-xs text-zinc-500 mt-0.5 break-words">
                  {body.trim() || "Your message preview…"}
                </p>
                {link.trim() && (
                  <p className="text-[11px] text-indigo-500 mt-1 truncate">
                    {link.trim()}
                  </p>
                )}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            ASIKKO · sent to <strong>{audienceLabel}</strong> via{" "}
            {channels.length ? channels.join(" · ") : "no channels selected"}.
          </p>
        </div>
      </div>

      {/* ── Confirm modal ── */}
      <Modal
        open={confirmOpen}
        onClose={() => (sending ? null : setConfirmOpen(false))}
        title="Send this broadcast?"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E0DAD0] bg-zinc-50 p-3 space-y-1.5 text-sm">
            <p className="font-bold text-zinc-800">{title.trim()}</p>
            <p className="text-zinc-500 text-xs">{body.trim()}</p>
          </div>

          <ul className="text-sm text-zinc-600 space-y-1">
            <li>
              <span className="text-zinc-400">Audience:</span>{" "}
              <strong>{audienceLabel}</strong>
              {audience === "event" && selectedEvent
                ? ` — ${selectedEvent.title}`
                : ""}
            </li>
            <li>
              <span className="text-zinc-400">Recipients:</span>{" "}
              <strong>
                {showPreviewLoading
                  ? "…"
                  : preview
                    ? `≈ ${preview.count.toLocaleString()}`
                    : "unknown"}
              </strong>
              {preview?.truncated && (
                <span className="text-amber-600"> (capped)</span>
              )}
            </li>
            <li>
              <span className="text-zinc-400">Channels:</span>{" "}
              <strong>{channels.join(" · ")}</strong>
            </li>
          </ul>

          {audience === "all" && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-700">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <p>
                This reaches <strong>every registered user</strong>. Double-check
                the wording — there is no undo.
              </p>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={sending}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="flame"
              onClick={sendBroadcast}
              loading={sending}
              className="flex-1"
            >
              <Send className="w-4 h-4" /> Confirm &amp; send
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
