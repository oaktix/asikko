"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X, Send, Loader2 } from "lucide-react";

interface Props {
  ticketId: string;
  eventTitle: string;
  onClose: () => void;
}

export default function TransferTicketModal({ ticketId, eventTitle, onClose }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast.error("Enter the recipient's name and email.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/tickets/transfer/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_id: ticketId, to_name: name.trim(), to_email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.error || "Could not start the transfer.");
        setSubmitting(false);
        return;
      }
      toast.success(`Transfer sent to ${email.trim()}. They'll get an email to accept.`);
      onClose();
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4"
      onClick={onClose}
    >
      <div
        className="modal-panel w-full max-w-md glass-card p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-400"
        >
          <X className="w-4 h-4" />
        </button>

        <h3 className="text-xl font-bold font-heading mb-1">Transfer ticket</h3>
        <p className="text-sm text-zinc-400 mb-5">
          Send your ticket for <span className="text-zinc-200 font-semibold">{eventTitle}</span> to
          someone else. They&apos;ll get an email to accept it — ownership only moves once they do.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="transfer-name" className="text-xs font-bold text-zinc-400 uppercase tracking-wide">
              Recipient name
            </label>
            <input
              id="transfer-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Their full name"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 outline-none focus:border-flame-500 text-sm font-semibold text-white placeholder:text-zinc-600 transition-colors"
              required
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="transfer-email" className="text-xs font-bold text-zinc-400 uppercase tracking-wide">
              Recipient email
            </label>
            <input
              id="transfer-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="their@email.com"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 outline-none focus:border-flame-500 text-sm font-semibold text-white placeholder:text-zinc-600 transition-colors"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-flame-500 hover:bg-flame-600 disabled:opacity-50 text-white font-bold text-sm transition-colors"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send transfer
          </button>
        </form>
      </div>
    </div>
  );
}
