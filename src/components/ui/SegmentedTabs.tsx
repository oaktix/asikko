"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** iOS-style segmented control with a spring active indicator. */
export function SegmentedTabs({
  tabs,
  value,
  onChange,
  className,
  idBase = "seg",
}: {
  tabs: { value: string; label: React.ReactNode }[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  idBase?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900",
        className
      )}
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className="press relative rounded-lg px-4 py-1.5 text-sm font-bold"
          >
            {active && (
              <motion.span
                layoutId={`${idBase}-active`}
                className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-zinc-800"
                transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
              />
            )}
            <span
              className={cn(
                "relative z-10 transition-colors duration-150",
                active ? "text-indigo-500" : "text-zinc-500 dark:text-zinc-400"
              )}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default SegmentedTabs;
