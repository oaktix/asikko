import * as React from "react";
import { cn } from "@/lib/utils";

type PillVariant = "neutral" | "flame" | "gold" | "bamboo";

const styles: Record<PillVariant, string> = {
  neutral: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
  flame: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
  gold: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  bamboo: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
};

export function Pill({
  variant = "neutral",
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: PillVariant }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide",
        styles[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export default Pill;
