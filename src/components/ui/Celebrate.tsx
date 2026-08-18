"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const COLORS = ["#0249E1", "#F0C040", "#3D6B4A", "#FFFFFF"];

/**
 * Rare-moment celebration: KKo panda pop + brand confetti burst.
 * Fires once when `run` flips true. Skipped under prefers-reduced-motion.
 */
export function Celebrate({ run, duration = 2600 }: { run: boolean; duration?: number }) {
  const reduce = useReducedMotion();
  const [show, setShow] = React.useState(false);
  const fired = React.useRef(false);

  React.useEffect(() => {
    if (run && !fired.current) {
      fired.current = true;
      setShow(true);
      const t = setTimeout(() => setShow(false), duration);
      return () => clearTimeout(t);
    }
  }, [run, duration]);

  const pieces = React.useMemo(
    () =>
      Array.from({ length: 28 }).map((_, i) => ({
        id: i,
        x: (Math.random() * 2 - 1) * 260,
        y: -(120 + Math.random() * 280),
        rotate: Math.random() * 360,
        color: COLORS[i % COLORS.length],
        delay: Math.random() * 0.12,
        size: 7 + Math.random() * 7,
        dur: 1.1 + Math.random() * 0.5,
      })),
    []
  );

  if (reduce) return null;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          aria-hidden
        >
          <motion.img
            src="/favicon.svg"
            alt=""
            className="h-24 w-24 drop-shadow-2xl"
            initial={{ scale: 0.6, y: 12, opacity: 0 }}
            animate={{ scale: [0.6, 1.12, 1], y: 0, opacity: 1 }}
            transition={{ duration: 0.6, ease: [0.34, 1.56, 0.64, 1] }}
          />
          {pieces.map((p) => (
            <motion.span
              key={p.id}
              className="absolute rounded-[2px]"
              style={{ width: p.size, height: p.size, backgroundColor: p.color }}
              initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
              animate={{ x: p.x, y: p.y, opacity: 0, rotate: p.rotate }}
              transition={{ duration: p.dur, ease: "easeOut", delay: p.delay }}
            />
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default Celebrate;
