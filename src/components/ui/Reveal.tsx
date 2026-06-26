"use client";

import * as React from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";

/**
 * Reveals children with a subtle fade-up the first time they scroll into view.
 * Honours prefers-reduced-motion (fades only, no movement).
 */
export function Reveal({
  children,
  delay = 0,
  className,
  as = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "li" | "section";
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const reduce = useReducedMotion();
  const MotionTag = motion[as] as typeof motion.div;

  return (
    <MotionTag
      ref={ref}
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : 12 }}
      animate={inView ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1], delay }}
    >
      {children}
    </MotionTag>
  );
}

export default Reveal;
