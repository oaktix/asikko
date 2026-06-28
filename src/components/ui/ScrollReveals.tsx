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

    const reveal = (el: Element) => el.classList.add("in-view");

    const supported = "IntersectionObserver" in window;
    const io = supported
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                reveal(entry.target);
                io!.unobserve(entry.target);
              }
            });
          },
          // threshold 0 => reveal as soon as ANY pixel enters the viewport. A
          // non-zero threshold left sections TALLER than the viewport stuck at
          // opacity:0 forever (they can never reach the ratio of their own
          // height), which is the "blank below the hero" bug.
          { rootMargin: "0px 0px -5% 0px", threshold: 0 }
        )
      : null;

    const revealOnScreen = () => {
      document
        .querySelectorAll<HTMLElement>("[data-reveal]:not(.in-view)")
        .forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.top < window.innerHeight && r.bottom > 0) reveal(el);
        });
    };

    const scan = () => {
      document
        .querySelectorAll<HTMLElement>("[data-reveal]:not(.in-view)")
        .forEach((el) => {
          if (el.dataset.revObserved) return;
          el.dataset.revObserved = "1";
          // At/above the fold reveals immediately; below-fold is observed and
          // reveals on scroll (threshold 0 makes this reliable for tall sections).
          const rect = el.getBoundingClientRect();
          if (!io || rect.top < window.innerHeight * 0.95) {
            reveal(el);
          } else {
            io.observe(el);
          }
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

    // Failsafe 1: reveal anything on-screen the observer hasn't yet (missed
    // initial callback), incl. content shifted into view by late layout.
    const f1 = window.setTimeout(revealOnScreen, 600);
    // Late layout (web fonts / hero image loading) can move content into view.
    const onLoad = () => window.setTimeout(revealOnScreen, 0);
    window.addEventListener("load", onLoad);
    // Failsafe 2 (ultimate): NEVER leave any [data-reveal] permanently hidden,
    // even if the observer misfires entirely. Reveals all remaining stragglers.
    const f2 = window.setTimeout(() => {
      document.querySelectorAll("[data-reveal]:not(.in-view)").forEach(reveal);
    }, 2500);

    return () => {
      io?.disconnect();
      mo.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(f1);
      window.clearTimeout(f2);
      window.removeEventListener("load", onLoad);
    };
  }, [pathname]);

  return null;
}
