"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { openCheckout } from "@/lib/payments/checkout-client";

interface PayButtonProps {
  email: string;
  /** What the buyer expects to pay. The server prices the order again. */
  amount: number;
  couponCode?: string;
  metadata: {
    event_id: string;
    ticket_type_name: string;
    quantity: number;
    guest_name?: string;
    /** Chosen departure for route events. */
    departure_id?: string | null;
    assignments?: Array<{
      self?: boolean;
      holder_name?: string;
      holder_email?: string;
      holder_user_id?: string;
      registration?: Record<string, unknown>;
    }>;
  };
  onSuccess: (reference: string) => void;
}

export default function PayButton({ email, amount, couponCode, metadata, onSuccess }: PayButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...metadata, departure_id: metadata.departure_id ?? undefined, email, coupon_code: couponCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Couldn't start your payment. Please try again.");
      await openCheckout({ reference: data.reference, onPaid: () => onSuccess(data.reference), onError: setError });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-2">
      <button
        type="button"
        onClick={() => void pay()}
        disabled={loading}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-flame-600 py-4 font-bold text-white shadow-lg transition-colors hover:bg-flame-700 disabled:bg-flame-400"
      >
        {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
        {loading ? "Opening payment…" : `Pay ₦${amount.toLocaleString()}`}
      </button>
      <p className="text-center text-xs text-zinc-500">Pay by bank transfer or OPay.</p>
      {error && <p role="alert" className="text-center text-sm font-semibold text-flame-500">{error}</p>}
    </div>
  );
}
