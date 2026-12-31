"use client";

const SDK = "https://checkout.bachs.io/bachs.js";

interface BachsEvent {
  type: string;
  data?: { message?: string };
}
interface BachsSdk {
  Initialize(options: { baseUrl?: string; onEvent?: (event: BachsEvent) => void }): unknown;
  Checkout: {
    open(args: { checkoutUrl: string; onEvent?: (event: BachsEvent) => void }): Promise<unknown>;
  };
}
declare global {
  interface Window {
    Bachs?: BachsSdk;
  }
}

let loading: Promise<BachsSdk> | null = null;

function loadSdk(): Promise<BachsSdk> {
  loading ??= new Promise<BachsSdk>((resolve, reject) => {
    const ready = () => {
      if (!window.Bachs) return reject(new Error("Bachs didn't load"));
      resolve(window.Bachs);
    };
    if (window.Bachs) return ready();
    const script = document.createElement("script");
    script.src = SDK;
    script.onload = ready;
    script.onerror = () => reject(new Error("Bachs didn't load"));
    document.body.appendChild(script);
  }).catch((err) => {
    loading = null; // Let the next attempt try again.
    throw err;
  });
  return loading;
}

/**
 * Pay for an order the server already priced and saved. Opens on top of the page,
 * or goes to the Bachs page when the overlay can't load. These callbacks only
 * update the screen: tickets are issued by the webhook.
 */
export async function openCheckout(opts: {
  reference: string;
  onPaid: () => void;
  onClose?: () => void;
  onError: (message: string) => void;
}): Promise<void> {
  const res = await fetch("/api/checkout/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reference: opts.reference }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Couldn't open the payment page. Please try again.");
  if (data.paid) return opts.onPaid();

  const onEvent = (event: BachsEvent) => {
    if (event.type === "checkout.completed") opts.onPaid();
    else if (event.type === "checkout.closed") opts.onClose?.();
    else if (event.type === "checkout.failed") opts.onError("The payment didn't go through. Please try again.");
    else if (event.type === "checkout.expired") opts.onError("This payment has expired. Please start again.");
  };
  try {
    const bachs = await loadSdk();
    // The script only accepts the live checkout unless told otherwise, so sandbox needs this.
    bachs.Initialize({ baseUrl: new URL(data.checkout_url).origin });
    await bachs.Checkout.open({ checkoutUrl: data.checkout_url, onEvent });
  } catch (err) {
    console.error("Payment overlay unavailable, using the full page:", err);
    window.location.assign(data.checkout_url);
  }
}
