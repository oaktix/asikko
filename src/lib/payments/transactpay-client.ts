"use client";

const SDK = "https://payment-web-sdk.transactpay.ai/v1/checkout";

function loadSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.CheckoutNS) return resolve();
    const script = document.createElement("script");
    script.src = SDK;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Couldn't load the payment page. Check your connection and try again."));
    document.body.appendChild(script);
  });
}

/** Open Transactpay for a transaction the server already priced and saved. */
export async function openTransactpay(opts: {
  reference: string;
  amount: number;
  email: string;
  name?: string | null;
  description: string;
  onSuccess: () => void;
  onClose: () => void;
  onError: (message: string) => void;
}): Promise<void> {
  await loadSdk();
  if (!window.CheckoutNS) throw new Error("Couldn't load the payment page.");
  const [first, ...rest] = (opts.name || "ASIKKO Buyer").trim().split(/\s+/);
  new window.CheckoutNS.PaymentCheckout({
    firstName: first || "ASIKKO",
    lastName: rest.join(" ") || "Buyer",
    mobile: "09000000000",
    country: "NG",
    email: opts.email,
    currency: "NGN",
    amount: opts.amount,
    reference: opts.reference,
    merchantReference: opts.reference,
    description: opts.description,
    apiKey: process.env.NEXT_PUBLIC_TRANSACTPAY_PUBLIC_KEY || "",
    encryptionKey: process.env.NEXT_PUBLIC_TRANSACTPAY_ENCRYPTION_KEY || "",
    onCompleted: (data) => {
      if (data?.status?.toLowerCase() === "successful") opts.onSuccess();
      else opts.onError(`Payment status: ${data?.status || "failed"}`);
    },
    onClose: opts.onClose,
    onError: () => opts.onError("The payment didn't go through. Please try again."),
  }).init();
}
