"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Global scroll-reveal driver. Any element with `data-reveal` fades + slides up
 * the first time it enters the viewport. Robust against content that streams in
 * after a loading.tsx / Suspense boundary resolves (re-scans via MutationObserver),
 * and never leaves on-screen content hidden (in-viewport failsafe).
 */
export default function ScrollReveals() {
  const pathname = usePathname();

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("reveal-ready");

    const supported = "IntersectionObserver" in window;
    const io = supported
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                entry.target.classList.add("in-view");
                io!.unobserve(entry.target);
              }
            });
          },
          { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
        )
      : null;

    const scan = () => {
      document
        .querySelectorAll<HTMLElement>("[data-reveal]:not(.in-view)")
        .forEach((el) => {
          if (el.dataset.revObserved) return;
          el.dataset.revObserved = "1";
          if (io) io.observe(el);
          else el.classList.add("in-view");
        });
    };

    scan();

    // Re-scan when content streams in (loading.tsx -> real content, Suspense, etc.)
    let raf = 0;
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(scan);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // Failsafe: anything already on screen but not yet revealed -> reveal it.
    const failsafe = window.setTimeout(() => {
      document
        .querySelectorAll<HTMLElement>("[data-reveal]:not(.in-view)")
        .forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.top < window.innerHeight && r.bottom > 0) el.classList.add("in-view");
        });
    }, 1200);

    return () => {
      io?.disconnect();
      mo.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(failsafe);
    };
  }, [pathname]);

  return null;
}
