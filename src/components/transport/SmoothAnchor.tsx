"use client";

import type { ReactNode } from "react";
import { useSmoothScroll } from "@/components/providers/SmoothScrollProvider";

/**
 * In-page link that glides to its target with Lenis, offset below the sticky
 * header. Falls back to the browser's own scrolling when Lenis is off
 * (for example when reduced motion is on).
 */
export default function SmoothAnchor({
  targetId,
  className,
  children,
}: {
  targetId: string;
  className?: string;
  children: ReactNode;
}) {
  const { lenis, scrollTo } = useSmoothScroll();

  const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const el = document.getElementById(targetId);
    if (!el) return;
    e.preventDefault();
    if (lenis) {
      scrollTo(el, { offset: -96, duration: 1.1 });
    } else {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    history.replaceState(null, "", `#${targetId}`);
  };

  return (
    <a href={`#${targetId}`} onClick={onClick} className={className}>
      {children}
    </a>
  );
}
