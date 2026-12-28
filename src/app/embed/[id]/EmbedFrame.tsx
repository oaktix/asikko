"use client";

import { useEffect, useRef } from "react";

/** Tells the host page when the form is ready and how tall it is. Nothing else. */
export default function EmbedFrame({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.parent === window) return;
    const send = () => window.parent.postMessage({ type: "asikko:resize", height: el.offsetHeight }, "*");
    const observer = new ResizeObserver(send);
    observer.observe(el);
    send();
    window.parent.postMessage({ type: "asikko:ready" }, "*");
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} data-bare-page className="mx-auto w-full max-w-xl rounded-2xl border border-[#E0DAD0] bg-[#FBF9F5] p-4 text-zinc-900 sm:p-6">
      {children}
    </div>
  );
}
