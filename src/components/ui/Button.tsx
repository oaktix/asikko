"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { applyMagneticPull, resetMagneticPull } from "@/lib/motion/gsap";

export type ButtonVariant =
  | "primary"        // Revolut White pill on dark canvas (#FFFFFF on #000000)
  | "dark"           // Revolut Dark pill on light canvas (#000000 on #F5F0E8 / #FFFFFF)
  | "flame"          // Asikko signature brand punch (#FF3D1F)
  | "gold"           // Asikko celebration gold (#F0C040)
  | "bamboo"         // Asikko growth bamboo (#3D6B4A)
  | "outline"        // Neutral outline
  | "outline-dark"   // White hairline on dark
  | "outline-light"  // Dark hairline on light
  | "ghost"          // Ghost button
  | "subtle";        // Subtle button

export type ButtonSize = "sm" | "md" | "lg" | "icon";

const base =
  "inline-flex items-center justify-center gap-2 font-semibold select-none rounded-full " +
  "transition-[transform,background-color,border-color,color,box-shadow] duration-[140ms] [transition-timing-function:var(--ease-out)] " +
  "active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3D1F]/50 focus-visible:ring-offset-2 " +
  "focus-visible:ring-offset-[#F5F0E8] dark:focus-visible:ring-offset-[#000000] [touch-action:manipulation]";

const variants: Record<ButtonVariant, string> = {
  // Revolut Primary: The brightest pixel on dark canvas
  primary:
    "bg-white text-black hover:bg-zinc-200 border border-transparent shadow-sm",
  // Revolut Dark: Dark pill on light catalogue canvas
  dark:
    "bg-black text-white hover:bg-zinc-800 border border-transparent shadow-sm",
  // Asikko Flame: Primary brand stamp
  flame:
    "bg-[#FF3D1F] text-white hover:bg-[#E02C10] border border-transparent shadow-sm",
  gold:
    "bg-[#F0C040] text-black hover:bg-[#E0B030] border border-transparent",
  bamboo:
    "bg-[#3D6B4A] text-white hover:bg-[#32583C] border border-transparent",
  outline:
    "border border-black/15 dark:border-white/20 text-zinc-900 dark:text-zinc-100 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]",
  "outline-dark":
    "border border-white/20 text-white bg-transparent hover:bg-white/10",
  "outline-light":
    "border border-black/15 text-black bg-transparent hover:bg-black/5",
  ghost:
    "text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]",
  subtle:
    "bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-xs tracking-tight",
  md: "h-11 px-6 text-sm tracking-tight",
  lg: "h-12 px-8 text-base tracking-tight",
  icon: "h-11 w-11 p-0",
};

export function buttonVariants({
  variant = "flame",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(base, variants[variant], sizes[size], className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  magnetic?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "flame",
      size = "md",
      loading = false,
      disabled,
      magnetic = false,
      onMouseMove,
      onMouseLeave,
      children,
      ...props
    },
    ref
  ) => {
    const internalRef = React.useRef<HTMLButtonElement | null>(null);
    const combinedRef = (node: HTMLButtonElement | null) => {
      internalRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as React.MutableRefObject<HTMLButtonElement | null>).current = node;
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (magnetic && !disabled && !loading) {
        applyMagneticPull(e, internalRef.current, 0.2);
      }
      onMouseMove?.(e);
    };

    const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (magnetic) {
        resetMagneticPull(internalRef.current);
      }
      onMouseLeave?.(e);
    };

    return (
      <button
        ref={combinedRef}
        className={buttonVariants({ variant, size, className })}
        disabled={disabled || loading}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        {...props}
      >
        {loading && (
          <Loader2
            className="h-4 w-4 animate-spin shrink-0"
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
