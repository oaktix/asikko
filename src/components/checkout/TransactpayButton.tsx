"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

interface TransactpayButtonProps {
  email: string;
  amount: number;
  firstName?: string;
  lastName?: string;
  phone?: string;
  couponCode?: string;
  metadata: {
    event_id: string;
    ticket_type_name: string;
    quantity: number;
    user_id: string;
    guest_name?: string;
    /** Chosen departure for route events. Required by the server for routes. */
    departure_id?: string | null;
    /**
     * Per-ticket holder assignments (issue #8). Forwarded to
     * /api/checkout/initialize, which persists them into the pending
     * transaction's metadata so the webhook can read metadata.assignments.
     */
    assignments?: Array<{
      self?: boolean;
      holder_name?: string;
      holder_email?: string;
      holder_user_id?: string;
      registration?: Record<string, unknown>;
    }>;
  };
  onSuccess: (reference: string) => void;
  onClose: () => void;
}

declare global {
  interface Window {
    CheckoutNS?: {
      PaymentCheckout: new (options: {
        firstName: string;
        lastName: string;
        mobile: string;
        country: string;
        email: string;
        currency: string;
        amount: number;
        reference: string;
        merchantReference: string;
        description: string;
        apiKey: string;
        encryptionKey: string;
        onCompleted: (data: { status?: string; reference?: string; [key: string]: unknown }) => void;
        onClose: () => void;
        onError: (error: unknown) => void;
      }) => { init: () => void };
    };
  }
}

const loadTransactpayScript = (): Promise<boolean> => {
  return new Promise((resolve) => {
    if (window.CheckoutNS) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://payment-web-sdk.transactpay.ai/v1/checkout";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

export default function TransactpayButton({
  email,
  amount,
  firstName,
  lastName,
  phone,
  couponCode,
  metadata,
  onSuccess,
  onClose,
}: TransactpayButtonProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePay = async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      // 1. Load the script first
      const scriptLoaded = await loadTransactpayScript();
      if (!scriptLoaded || !window.CheckoutNS) {
        throw new Error("Failed to load Transactpay checkout script.");
      }

      // Amplify attribution — read the `asikko_ref` cookie (best-effort). The
      // server also falls back to the cookie via next/headers, so this is purely
      // an optional belt-and-braces signal.
      const refCookie =
        typeof document !== "undefined"
          ? document.cookie
              .split("; ")
              .find((c) => c.startsWith("asikko_ref="))
              ?.split("=")[1]
          : undefined;
      const ref = refCookie ? decodeURIComponent(refCookie) : undefined;

      // 2. Initialize checkout session on server to get the reference
      const res = await fetch("/api/checkout/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          amount,
          event_id: metadata.event_id,
          ticket_type_name: metadata.ticket_type_name,
          quantity: metadata.quantity,
          user_id: metadata.user_id,
          guest_name: metadata.guest_name,
          coupon_code: couponCode,
          assignments: metadata.assignments,
          departure_id: metadata.departure_id ?? undefined,
          ref,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to initialize transaction.");
      }

      const { reference, amount: confirmedAmount } = await res.json();

      // 3. Prepare parameters
      const fullName = (firstName && lastName)
        ? `${firstName} ${lastName}`
        : (metadata.guest_name || "ASIKKO Buyer");
      const nameParts = fullName.trim().split(/\s+/);
      const derivedFirstName = nameParts[0] || "ASIKKO";
      const derivedLastName = nameParts.slice(1).join(" ") || "Buyer";
      const derivedPhone = phone || "09000000000";

      const apiKey = process.env.NEXT_PUBLIC_TRANSACTPAY_PUBLIC_KEY || "";
      const encryptionKey = process.env.NEXT_PUBLIC_TRANSACTPAY_ENCRYPTION_KEY || "";

      // 4. Initialize Payment Checkout
      const checkout = new window.CheckoutNS.PaymentCheckout({
        firstName: derivedFirstName,
        lastName: derivedLastName,
        mobile: derivedPhone,
        country: "NG",
        email: email,
        currency: "NGN",
        amount: confirmedAmount, // Use server-computed amount (source of truth)
        reference: reference,
        merchantReference: reference,
        description: `${metadata.quantity}x ${metadata.ticket_type_name} for ASIKKO Event`,
        apiKey,
        encryptionKey,
        onCompleted: (data) => {
          console.log("Transactpay complete callback data:", data);
          if (data?.status?.toLowerCase() === "successful") {
            onSuccess(reference);
          } else {
            setErrorMsg("Payment status: " + (data?.status || "Failed"));
          }
        },
        onClose: () => {
          onClose();
        },
        onError: (err) => {
          console.error("Transactpay error callback:", err);
          setErrorMsg("Payment error occurred. Please try again.");
        },
      });

      checkout.init();
    } catch (err: unknown) {
      console.error("Transactpay error:", err);
      setErrorMsg((err as Error).message || "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-2">
      <button
        onClick={handlePay}
        disabled={loading}
        className="w-full py-4 rounded-xl bg-flame-600 text-white font-bold hover:bg-flame-700 transition-colors shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:bg-flame-400"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Initializing Payment...
          </>
        ) : (
          `Pay ₦${amount.toLocaleString()}`
        )}
      </button>
      {errorMsg && (
        <p className="text-flame-500 text-xs font-bold text-center">{errorMsg}</p>
      )}
    </div>
  );
}
