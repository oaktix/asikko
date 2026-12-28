"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useSmoothScroll } from "@/components/providers/SmoothScrollProvider";

/** The element that scrolls this site: a preview box, or null for the window. */
function findScroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

/**
 * Motion for event websites, driven by data attributes in SiteRenderer:
 *   data-m="rise|slide|zoom"  reveal once when scrolled to
 *   data-parallax="drift|grow" hero artwork
 *   data-drift, data-fill      tied to scroll position
 *   data-count                 numbers count up
 *   data-spot, data-magnet     pointer and touch
 *   data-lookbook              vertical scroll moves a sideways gallery (desktop)
 * Everything is readable without it, and it stays off for reduced motion.
 */
export default function SiteMotion({
  level,
  signature,
  className,
  style,
  children,
}: {
  level: "full" | "subtle" | "off";
  /** Changes when the page structure does, so effects are rebuilt. */
  signature: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const smooth = useSmoothScroll();
  const scrollWindowTo = useRef(smooth.scrollTo);
  useEffect(() => {
    scrollWindowTo.current = smooth.scrollTo;
  });

  useEffect(() => {
    const root = ref.current;
    if (!root || level === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);

    const full = level === "full";
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const box = findScroller(root);
    const viewHeight = () => box?.clientHeight ?? window.innerHeight;
    const all = <T extends HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)];
    const cleanups: (() => void)[] = [];

    // Lenis already runs on the window. Preview boxes scroll separately, so give
    // them their own. Touch devices keep their natural scrolling.
    let lenis: Lenis | null = null;
    if (box && full && mouse && box.firstElementChild) {
      const instance = new Lenis({ wrapper: box, content: box.firstElementChild as HTMLElement, duration: 1.1 });
      const tick = (time: number) => instance.raf(time * 1000);
      gsap.ticker.add(tick);
      lenis = instance;
      cleanups.push(() => {
        gsap.ticker.remove(tick);
        instance.destroy();
      });
    }

    const onClick = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      const target = link && root.querySelector<HTMLElement>(`[id="${link.hash.slice(1)}"]`);
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target);
      else if (box) target.scrollIntoView({ behavior: "smooth" });
      else scrollWindowTo.current(target);
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    };
    root.addEventListener("click", onClick);
    cleanups.push(() => root.removeEventListener("click", onClick));

    const ctx = gsap.context(() => {
      // ── Reveals ──────────────────────────────────────────────────────────
      const boxTop = box?.getBoundingClientRect().top ?? 0;
      const hidden = all("[data-m]").filter((el) => {
        // Cards waiting off-screen in a swipe row must never be left hidden.
        const row = el.closest<HTMLElement>(".snap-x");
        if (row && row.scrollWidth > row.clientWidth + 1) return false;
        return el.getBoundingClientRect().top > boxTop + viewHeight() * 0.95;
      });
      const from = (el: HTMLElement) =>
        !full
          ? { opacity: 0, y: 10 }
          : el.dataset.m === "slide"
            ? { opacity: 0, x: -70 }
            : el.dataset.m === "zoom"
              ? { opacity: 0, scale: 0.92 }
              : { opacity: 0, y: 36 };
      hidden.forEach((el) => gsap.set(el, from(el)));
      const seen = new IntersectionObserver(
        (entries) => {
          const now = entries.filter((x) => x.isIntersecting).map((x) => x.target as HTMLElement);
          if (!now.length) return;
          now.forEach((el) => seen.unobserve(el));
          ctx.add(() => {
            gsap.to(now, { opacity: 1, x: 0, y: 0, scale: 1, duration: full ? 0.7 : 0.4, ease: "power3.out", stagger: 0.07, clearProps: "transform,opacity" });
          });
        },
        // The huge top margin counts anything already scrolled past as seen.
        { root: box, rootMargin: "100000px 0px -6% 0px" },
      );
      hidden.forEach((el) => seen.observe(el));
      cleanups.push(() => seen.disconnect());
      if (!full) return;

      // ── Tied to scroll ───────────────────────────────────────────────────
      const base = { scroller: box ?? undefined, scrub: true as const, invalidateOnRefresh: true };
      all("[data-parallax]").forEach((el) => {
        const grow = el.dataset.parallax === "grow";
        gsap.to(el, {
          ...(grow ? { scale: 1.16, transformOrigin: "50% 100%" } : { yPercent: mouse ? 16 : 9 }),
          ease: "none",
          scrollTrigger: { ...base, trigger: el.parentElement, start: "top top", end: "bottom top" },
        });
      });
      all("[data-drift]").forEach((el) => {
        gsap.fromTo(el, { xPercent: 0 }, { xPercent: -30, ease: "none", scrollTrigger: { ...base, trigger: el.parentElement, start: "top bottom", end: "bottom top" } });
      });
      all("[data-fill]").forEach((el) => {
        gsap.fromTo(el, { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { ...base, trigger: el.parentElement, start: "top 75%", end: "bottom 60%" } });
      });

      // ── Sideways lookbook: only with a mouse; touch swipes it instead ────
      if (mouse && root.clientWidth >= 900) {
        all("[data-lookbook]").forEach((wrap) => {
          const view = wrap.firstElementChild as HTMLElement;
          const distance = () => Math.max(0, view.scrollWidth - view.clientWidth);
          const size = () => {
            wrap.style.height = `${view.offsetHeight + distance()}px`;
            view.style.top = `${Math.max(0, (viewHeight() - view.offsetHeight) / 2)}px`;
          };
          view.style.position = "sticky";
          view.style.scrollSnapType = "none";
          size();
          ScrollTrigger.addEventListener("refreshInit", size);
          gsap.to(view, {
            scrollLeft: distance,
            ease: "none",
            scrollTrigger: {
              ...base,
              trigger: wrap,
              start: () => `top ${Math.max(0, (viewHeight() - view.offsetHeight) / 2)}px`,
              end: () => `+=${distance()}`,
            },
          });
          cleanups.push(() => {
            ScrollTrigger.removeEventListener("refreshInit", size);
            wrap.style.height = view.style.position = view.style.top = view.style.scrollSnapType = "";
          });
        });
      }

      // ── Numbers ──────────────────────────────────────────────────────────
      const counters = new IntersectionObserver(
        (entries) =>
          entries.forEach((x) => {
            if (!x.isIntersecting) return;
            counters.unobserve(x.target);
            const node = x.target.firstChild;
            const text = node?.nodeValue ?? "";
            const match = text.match(/\d[\d,]*/);
            if (!node || !match) return;
            const end = Number(match[0].replace(/,/g, ""));
            const n = { v: 0 };
            const tween = gsap.to(n, {
              v: end,
              duration: 1.1,
              ease: "power2.out",
              onUpdate: () => {
                const v = Math.round(n.v);
                node.nodeValue = text.replace(match[0], match[0].includes(",") ? v.toLocaleString("en-NG") : String(v));
              },
              onComplete: () => {
                node.nodeValue = text;
              },
            });
            cleanups.push(() => {
              if (tween.isActive()) node.nodeValue = text;
              tween.kill();
            });
          }),
        { root: box, threshold: 0.6 },
      );
      all("[data-count]").forEach((el) => counters.observe(el));
      cleanups.push(() => counters.disconnect());

      // ── Pointer and touch ────────────────────────────────────────────────
      let lit: HTMLElement | null = null;
      const light = (e: PointerEvent) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-spot]");
        if (lit && lit !== el) lit.classList.remove("is-lit");
        lit = el;
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--spot-x", `${e.clientX - r.left}px`);
        el.style.setProperty("--spot-y", `${e.clientY - r.top}px`);
        el.classList.add("is-lit");
      };
      const dark = () => {
        lit?.classList.remove("is-lit");
        lit = null;
      };
      root.addEventListener("pointermove", light, { passive: true });
      root.addEventListener("pointerdown", light, { passive: true });
      root.addEventListener("pointerleave", dark);
      root.addEventListener("pointercancel", dark);
      cleanups.push(() => {
        dark();
        root.removeEventListener("pointermove", light);
        root.removeEventListener("pointerdown", light);
        root.removeEventListener("pointerleave", dark);
        root.removeEventListener("pointercancel", dark);
      });

      if (mouse) {
        all("[data-magnet]").forEach((el) => {
          const pull = (e: PointerEvent) => {
            const r = el.getBoundingClientRect();
            gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.2, y: (e.clientY - r.top - r.height / 2) * 0.25, duration: 0.3, overwrite: "auto" });
          };
          const rest = () => gsap.to(el, { x: 0, y: 0, duration: 0.5, ease: "power3.out", overwrite: "auto" });
          el.addEventListener("pointermove", pull);
          el.addEventListener("pointerleave", rest);
          cleanups.push(() => {
            el.removeEventListener("pointermove", pull);
            el.removeEventListener("pointerleave", rest);
          });
        });
      }
    }, root);

    // Images, fonts and edits change the height, so measure again when they do.
    let timer: ReturnType<typeof setTimeout>;
    let height = root.offsetHeight;
    const resize = new ResizeObserver(() => {
      if (Math.abs(root.offsetHeight - height) < 2) return;
      height = root.offsetHeight;
      clearTimeout(timer);
      timer = setTimeout(() => ScrollTrigger.refresh(), 200);
    });
    resize.observe(root);

    return () => {
      clearTimeout(timer);
      resize.disconnect();
      cleanups.forEach((fn) => fn());
      ctx.revert();
    };
  }, [level, signature]);

  return (
    <div ref={ref} data-motion={level} className={className} style={style}>
      {children}
    </div>
  );
}
