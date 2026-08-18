"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS: { q: string; a: string }[] = [
  {
    q: "Who can use FlexPay?",
    a: "Any logged-in user buying an eligible paid event can use FlexPay. You'll need to be signed in and accept the FlexPay Terms at checkout — that's it.",
  },
  {
    q: "Can I pay any amount?",
    a: "Yes. Your first payment just needs to be at least 30% of the total to reserve your spot. After that, you can put any amount you like toward the balance.",
  },
  {
    q: "Can I pay multiple times?",
    a: "As many times as you like — even several times in a single day. Pay whenever it suits you, in whatever amounts work for your budget.",
  },
  {
    q: "When do I receive my ticket?",
    a: "The instant your balance hits 100%, your QR ticket is generated and delivered automatically. No waiting, no extra steps.",
  },
  {
    q: "What happens if I don't complete payment?",
    a: "If the balance isn't fully paid by the time the event starts, the plan is cancelled, the ticket isn't issued, and amounts already paid are forfeited — as set out in the FlexPay Terms. We always recommend finishing your plan in good time.",
  },
  {
    q: "Can I request a refund?",
    a: "Refunds apply only to plans that aren't fully paid yet, and your first payment (the reservation deposit) is non-refundable. An approved refund returns only the installments you paid after the deposit, minus processing fees, if requested at least 48 hours before the event. Once a plan is fully paid, the ticket is settled to the organizer and can't be refunded through FlexPay.",
  },
  {
    q: "Why isn't my first payment refundable?",
    a: "Your first payment secures your reserved ticket and removes it from public inventory. Since organizers reserve your place immediately, this reservation payment can't be refunded.",
  },
  {
    q: "Can organizers disable FlexPay?",
    a: "Yes. FlexPay is on by default, but an organizer can switch it off for any individual event, so it won't appear on every listing.",
  },
];

export default function FaqAccordion() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      {FAQS.map((item, i) => {
        const isOpen = open === i;
        return (
          <div
            key={item.q}
            className="overflow-hidden rounded-2xl border border-[#FF3D1F] bg-white dark:border-white/10 dark:bg-zinc-900"
          >
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : i)}
              aria-expanded={isOpen}
              className="press flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
            >
              <span className="font-heading text-sm font-extrabold text-zinc-900 dark:text-zinc-100 sm:text-base">
                {item.q}
              </span>
              <ChevronDown
                className={`h-5 w-5 flex-none text-[#FF3D1F] transition-transform duration-300 ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            <div
              className={`grid transition-all duration-300 ease-out ${
                isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="overflow-hidden">
                <p className="px-5 pb-5 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {item.a}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
