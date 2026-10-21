"use client";

import React, { useEffect, useState, useRef } from "react";

interface RollingNumberProps {
  target: number;
  duration?: number; // ms
  prefix?: string;
  suffix?: string;
  formatNumber?: boolean;
  className?: string;
}

export function RollingNumber({
  target,
  duration = 1000,
  prefix = "",
  suffix = "",
  formatNumber = true,
  className = "",
}: RollingNumberProps) {
  const [current, setCurrent] = useState(target);
  const startRef = useRef(0);
  const startTimeRef = useRef<number | null>(null);

  useEffect(() => {
    // Respect reduced motion
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCurrent(target);
      return;
    }

    startRef.current = current;
    startTimeRef.current = null;
    let animFrame: number;

    const animate = (timestamp: number) => {
      if (!startTimeRef.current) startTimeRef.current = timestamp;
      const progress = Math.min((timestamp - startTimeRef.current) / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = Math.floor(startRef.current + (target - startRef.current) * eased);
      setCurrent(val);

      if (progress < 1) {
        animFrame = requestAnimationFrame(animate);
      } else {
        setCurrent(target);
      }
    };

    animFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animFrame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, duration]);

  const display = formatNumber ? current.toLocaleString() : current.toString();

  return (
    <span className={`tabular-nums font-heading ${className}`}>
      {prefix}
      {display}
      {suffix}
    </span>
  );
}

export default RollingNumber;
