import * as React from "react";
import { cn } from "@/lib/utils";

type PillVariant = "neutral" | "flame" | "gold" | "bamboo";

const styles: Record<PillVariant, string> = {
  neutral: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
  flame: "bg-flame-500/12 text-flame-600 dark:text-flame-400",
  gold: "bg-gold-500/15 text-gold-700 dark:text-gold-400",
  bamboo: "bg-bamboo-500/12 text-bamboo-600 dark:text-bamboo-400",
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
