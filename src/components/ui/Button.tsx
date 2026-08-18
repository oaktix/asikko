import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Variant = "flame" | "gold" | "bamboo" | "outline" | "ghost" | "subtle";
type Size = "sm" | "md" | "lg" | "icon";

const base =
  "inline-flex items-center justify-center gap-2 font-bold rounded-xl select-none " +
  "transition-[transform,background-color,border-color,color,box-shadow] duration-[120ms] [transition-timing-function:var(--ease-out)] " +
  "active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50 focus-visible:ring-offset-2 " +
  "focus-visible:ring-offset-[#FFFFFF] dark:focus-visible:ring-offset-[#0D0D0D] [touch-action:manipulation]";

const variants: Record<Variant, string> = {
  flame:
    "bg-indigo-500 text-white shadow-sm shadow-indigo-500/20 hover:bg-indigo-600",
  gold:
    "bg-amber-500 text-[#0D0D0D] shadow-sm shadow-amber-500/20 hover:bg-amber-400",
  bamboo:
    "bg-emerald-500 text-white shadow-sm shadow-emerald-500/20 hover:bg-emerald-600",
  outline:
    "border border-[#80B0EC] dark:border-white/15 text-zinc-900 dark:text-zinc-100 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]",
  ghost:
    "text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]",
  subtle:
    "bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-7 text-base",
  icon: "h-11 w-11 p-0",
};

export function buttonVariants({
  variant = "flame",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(base, variants[variant], sizes[size], className);
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "flame", size = "md", loading = false, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={buttonVariants({ variant, size, className })}
        disabled={disabled || loading}
        {...props}
      >
        {loading && (
          <Loader2
            className="h-4 w-4 animate-spin"
            style={{ animationDuration: "0.6s" }}
            aria-hidden
          />
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

export default Button;
