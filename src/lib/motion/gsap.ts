"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

/**
 * Reusable React Hook for running GSAP animations inside a scoped gsap.context().
 * Automatically reverts animations, prevents memory leaks, and handles React strict-mode double-mounting.
 */
export function useGsapContext(
  animationCallback: (ctx: gsap.Context) => void,
  scopeRef?: React.RefObject<HTMLElement | null>,
  dependencies: unknown[] = []
) {
  useEffect(() => {
    // Respect user motion preferences
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const scope = scopeRef?.current || undefined;
    const ctx = gsap.context(animationCallback, scope);

    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);
}

/**
 * Magnetic interaction helper: pulls target slightly toward the user's cursor
 * for tactile physical responsiveness on pill buttons.
 */
export function applyMagneticPull(
  e: React.MouseEvent<HTMLElement>,
  element: HTMLElement | null,
  strength = 0.25
) {
  if (!element) return;
  const { clientX, clientY, currentTarget } = e;
  const { left, top, width, height } = currentTarget.getBoundingClientRect();
  const x = (clientX - (left + width / 2)) * strength;
  const y = (clientY - (top + height / 2)) * strength;

  gsap.to(element, {
    x,
    y,
    duration: 0.3,
    ease: "power2.out",
    overwrite: "auto",
  });
}

export function resetMagneticPull(element: HTMLElement | null) {
  if (!element) return;
  gsap.to(element, {
    x: 0,
    y: 0,
    duration: 0.6,
    ease: "elastic.out(1, 0.4)",
    overwrite: "auto",
  });
}

export { gsap };
