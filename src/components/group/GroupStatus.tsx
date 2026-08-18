"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, Copy, PartyPopper, Users } from "lucide-react";
import Button from "@/components/ui/Button";

const NGN = (n: number) => `₦${Number(n || 0).toLocaleString()}`;

interface GroupData {
  group: {
    id: string;
    status: string;
    quantity: number;
    ticket_type: string;
    total_amount: number;
    split_mode: string;
    invite_token: string;
    expires_at: string;
  };
  members: Array<{
    id: string;
    email: string;
    share_amount: number;
    status: string;
  }>;
  event: {
    id: string;
    title: string;
    slug: string;
    start_date: string;
    venue_details: unknown;
    featured_image: string | null;
  } | null;
}

export default function GroupStatus({ groupId }: { groupId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState<GroupData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [myEmail, setMyEmail] = useState("");
  const [myName, setMyName] = useState("");
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payMsg, setPayMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const invite = searchParams.get("invite") ?? undefined;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = invite ? `?invite=${invite}` : "";
      const res = await fetch(`/api/group-orders/${groupId}${qs}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn't load this group");
      setData(json);
      // If the visitor is a member, pre-fill their email for quick payment.
      if (json.members?.length === 1) setMyEmail(json.members[0].email);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [groupId, invite]);

  useEffect(() => {
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, [load]);

  const isMember = useMemo(
    () => !!data?.members.some((m) => m.email === myEmail.trim().toLowerCase()),
    [data, myEmail],
  );

  const payedCount = data?.members.filter((m) => m.status === "paid").length ?? 0;
  const complete = data?.group.status === "complete";
  const expired = data?.group.status === "expired" || data?.group.status === "cancelled";
  const progressPct = data ? Math.round((payedCount / data.members.length) * 100) : 0;

  const openCheckout = async (member: { id: string; email: string; share_amount: number }) => {
    setPayMsg(null);
    setPayingId(member.id);
    try {
      const res = await fetch(`/api/group-orders/${groupId}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          member_email: member.email,
          guest_name: myName.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not start payment");

      const w = window as unknown as {
        CheckoutNS?: { PaymentCheckout: new (o: Record<string, unknown>) => { init: () => void } };
      };
      if (!w.CheckoutNS) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "https://payment-web-sdk.transactpay.ai/v1/checkout";
          s.onload = () => resolve();
          s.onerror = () => reject(new Error("Couldn't load the secure payment window."));
          document.body.appendChild(s);
        });
      }
      const nameParts = (myName.trim() || "Group Member").split(/\s+/);
      const checkout = new (w as unknown as {
        CheckoutNS: { PaymentCheckout: new (o: Record<string, unknown>) => { init: () => void } };
      }).CheckoutNS.PaymentCheckout({
        firstName: nameParts[0] || "Group",
        lastName: nameParts.slice(1).join(" ") || "Member",
        mobile: "09000000000",
        country: "NG",
        email: member.email,
        currency: "NGN",
        amount: json.amount,
        reference: json.reference,
        merchantReference: json.reference,
        description: `Group share for ${data?.event?.title ?? "event"}`,
        apiKey: process.env.NEXT_PUBLIC_TRANSACTPAY_PUBLIC_KEY || "",
        encryptionKey: process.env.NEXT_PUBLIC_TRANSACTPAY_ENCRYPTION_KEY || "",
        onCompleted: (d: { status?: string }) => {
          if (d?.status?.toLowerCase() === "successful") {
            setPayMsg("Payment successful! Your seat is confirmed.");
            setTimeout(load, 1500);
          } else {
            setPayMsg("Payment status: " + (d?.status || "Failed"));
          }
        },
        onClose: () => setPayingId(null),
        onError: () => setPayingId(null),
      });
      checkout.init();
    } catch (err) {
      setPayMsg((err as Error).message);
      setPayingId(null);
    }
  };

  const copyLink = async () => {
    if (!data) return;
    const url = `${window.location.origin}/group-orders/${data.group.id}?invite=${data.group.invite_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* noop */
    }
  };

  if (error) {
    return (
      <div className="text-center py-16">
        <p className="font-bold text-zinc-700">{error}</p>
      </div>
    );
  }

  if (loading && !data) {
    return <div className="h-40 rounded-2xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />;
  }

  if (!data) return null;
  const { group, members, event } = data;

  return (
    <div className="space-y-6 pb-24 sm:pb-8">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] text-xs font-bold">
          <Users className="w-3.5 h-3.5" /> Group of {members.length}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[#0D0D0D] dark:text-white leading-tight">
          {complete ? "The whole group is in! 🎉" : expired ? "This group has closed" : "Group payment"}
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{event?.title ?? "Event"}</p>
      </div>

      {/* Progress */}
      <div className="rounded-2xl border border-[#E0DAD0] dark:border-white/10 bg-white/80 dark:bg-[#1A1A1A]/80 backdrop-blur-xl p-5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between text-sm">
          <span className="font-bold text-[#0D0D0D] dark:text-white">{payedCount} of {members.length} paid</span>
          {!complete && !expired && (
            <span className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <Clock className="w-3.5 h-3.5 text-[#FF3D1F]" />
              {Math.max(0, Math.round((new Date(group.expires_at).getTime() - Date.now()) / 3_600_000))}h left
            </span>
          )}
        </div>
        <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${complete ? "bg-[#3D6B4A]" : "bg-[#FF3D1F]"}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Total: <span className="font-bold text-[#0D0D0D] dark:text-zinc-100">{NGN(group.total_amount)}</span>
          {" · "}
          {group.split_mode === "equal" ? "Split evenly per ticket" : "Custom split"} · {group.quantity} × {group.ticket_type}
        </p>
      </div>

      {complete && (
        <div className="flex items-start gap-3 p-4 rounded-2xl border border-[#3D6B4A]/30 bg-[#3D6B4A]/10 text-[#3D6B4A] dark:text-emerald-300 text-sm font-medium">
          <PartyPopper className="w-5 h-5 shrink-0" />
          Everyone has paid! Tickets have been issued and sent to each member&apos;s email. See you at the event!
        </div>
      )}
      {expired && (
        <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm font-medium">
          This group order expired before everyone paid. You can start a new group purchase on the event page.
        </div>
      )}

      {/* Members */}
      <div className="rounded-2xl border border-[#E0DAD0] dark:border-white/10 bg-white/80 dark:bg-[#1A1A1A]/80 backdrop-blur-xl overflow-hidden shadow-sm">
        {members.map((m, i) => {
          const paid = m.status === "paid";
          const mine = m.email === myEmail.trim().toLowerCase();
          return (
            <div
              key={m.id}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 border-b border-zinc-100 dark:border-white/5 last:border-b-0 ${
                mine ? "bg-[#FF3D1F]/5 dark:bg-[#FF3D1F]/10" : ""
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 transition-all ${
                  paid
                    ? "bg-[#3D6B4A]/15 text-[#3D6B4A] dark:text-emerald-400 ring-2 ring-[#3D6B4A]/40 shadow-sm shadow-[#3D6B4A]/20"
                    : "bg-white dark:bg-zinc-800 border border-[#E0DAD0] dark:border-white/10 text-zinc-500"
                }`}>
                  {i + 1}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0D0D0D] dark:text-white truncate">
                    {m.email} {mine && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FF3D1F]/10 text-[#FF3D1F] ml-1">(you)</span>}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{NGN(m.share_amount)} share</p>
                </div>
              </div>
              {paid ? (
                <span className="flex items-center gap-1 text-xs font-bold text-[#3D6B4A] dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-4 h-4" /> Paid
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="flame"
                  loading={payingId === m.id}
                  disabled={expired}
                  onClick={() => openCheckout(m)}
                  className="shrink-0"
                >
                  Pay share
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {/* Payment identity — used to match the visitor's share & record their name */}
      {!complete && !expired && (
        <div className="rounded-2xl border border-[#E0DAD0] dark:border-white/10 bg-white/80 dark:bg-[#1A1A1A]/80 backdrop-blur-xl p-5 space-y-3 shadow-sm">
          <p className="text-sm font-bold text-[#0D0D0D] dark:text-white">Identify yourself to pay your share</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={myEmail}
              onChange={(e) => setMyEmail(e.target.value)}
              type="email"
              placeholder="Your email (must match the invite)"
              className="w-full bg-white dark:bg-[#0D0D0D] border border-[#E0DAD0] dark:border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#FF3D1F] text-[#0D0D0D] dark:text-white"
            />
            <input
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
              placeholder="Your name (optional, shows on the ticket)"
              className="w-full bg-white dark:bg-[#0D0D0D] border border-[#E0DAD0] dark:border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#FF3D1F] text-[#0D0D0D] dark:text-white"
            />
          </div>
          {isMember && myEmail.trim().toLowerCase() !== data.members[0]?.email && (
            <p className="text-xs text-[#3D6B4A] dark:text-emerald-400 font-bold">✓ Email matched — you can pay below.</p>
          )}
          {payMsg && (
            <p className={`text-xs font-bold ${payMsg.startsWith("Payment successful") ? "text-[#3D6B4A] dark:text-emerald-400" : "text-rose-500"}`}>
              {payMsg}
            </p>
          )}
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Invited by email? Your share already shows above — just type that email to unlock the button.
          </p>
        </div>
      )}

      {/* Initiator actions */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button variant="outline" size="sm" onClick={copyLink}>
          <Copy className="w-4 h-4 text-[#FF3D1F]" /> {copied ? "Copied!" : "Copy invite link"}
        </Button>
        {event?.slug && (
          <Button variant="ghost" size="sm" onClick={() => router.push(`/events/${event.slug}`)}>
            Back to event
          </Button>
        )}
      </div>
    </div>
  );
}