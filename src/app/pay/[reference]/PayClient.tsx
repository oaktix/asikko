"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Lock } from "lucide-react";
import { openTransactpay } from "@/lib/payments/transactpay-client";
import { useOrderStatus } from "@/components/checkout/useOrderStatus";

export default function PayClient(props: {
  reference: string;
  amount: number;
  status: string;
  email: string;
  name: string | null;
  title: string;
  detail: string;
  holdEnds: number | null;
  returnUrl: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const live = useOrderStatus(props.reference, props.status === "pending");
  const confirmed = props.status === "success" || live === "paid";

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const left = props.holdEnds && now ? Math.max(0, Math.floor((props.holdEnds - now) / 1000)) : null;
  const expired = left === 0;

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      await openTransactpay({
        reference: props.reference,
        amount: props.amount,
        email: props.email,
        name: props.name,
        description: `${props.title} ${props.detail}`.trim().slice(0, 120),
        onSuccess: () => setPaid(true),
        onClose: () => setBusy(false),
        onError: setError,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="w-full max-w-md rounded-3xl border border-[#E0DAD0] bg-white p-6 shadow-xl sm:p-8" aria-live="polite">
      <p className="font-heading text-lg font-extrabold">
        ASI<span className="text-[#FF3D1F]">KK</span>O
      </p>

      {confirmed || paid ? (
        <div className="mt-6 text-center">
          {confirmed ? (
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#3D6B4A]" aria-hidden />
          ) : (
            <Loader2 className="mx-auto h-12 w-12 animate-spin text-[#FF3D1F]" aria-hidden />
          )}
          <h1 className="mt-4 font-heading text-2xl font-extrabold">
            {confirmed ? "Payment confirmed" : "Confirming your payment"}
          </h1>
          <p className="mt-2 text-sm text-zinc-600">
            {confirmed ? "Check your email for the details." : "This usually takes a few seconds. You won't be charged twice."}
          </p>
          {props.returnUrl && (
            <a
              href={props.returnUrl}
              className="mt-6 flex min-h-12 items-center justify-center rounded-xl bg-[#FF3D1F] px-5 font-bold text-white"
            >
              Continue
            </a>
          )}
        </div>
      ) : (
        <>
          <h1 className="mt-6 font-heading text-2xl font-extrabold">{props.title}</h1>
          {props.detail && <p className="mt-1 text-sm text-zinc-600">{props.detail}</p>}
          <p className="mt-6 font-heading text-4xl font-extrabold">₦{props.amount.toLocaleString()}</p>
          {left !== null && !expired && (
            <p className="mt-2 text-sm font-semibold text-zinc-600">
              Held for you for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </p>
          )}
          {expired ? (
            <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">
              Your hold ran out, so these tickets are back on sale. Go back and start again.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => void pay()}
              disabled={busy || props.status !== "pending"}
              className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D1F] font-bold text-white disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
              Pay now
            </button>
          )}
          {error && <p className="mt-3 text-center text-sm font-semibold text-[#E02C10]">{error}</p>}
          <p className="mt-4 text-center text-xs text-zinc-500">Paid securely through Transactpay.</p>
        </>
      )}
    </section>
  );
}
