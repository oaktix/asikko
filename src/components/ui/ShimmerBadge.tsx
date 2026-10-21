"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface ShimmerBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  text?: string;
  children?: React.ReactNode;
  variant?: "flame" | "gold" | "bamboo" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function ShimmerBadge({
  text,
  children,
  variant = "flame",
  size = "sm",
  className = "",
  ...props
}: ShimmerBadgeProps) {
  const sizeStyles = {
    sm: "px-3 py-1 text-[11px]",
    md: "px-4 py-1.5 text-xs",
    lg: "px-5 py-2 text-sm",
  };

  const variantStyles = {
    flame: "bg-[#FF3D1F]/10 text-[#FF3D1F] border-[#FF3D1F]/30 dark:bg-[#FF3D1F]/15 dark:text-[#FF6B52]",
    gold: "bg-[#F0C040]/15 text-[#B08000] dark:text-[#F0C040] border-[#F0C040]/30",
    bamboo: "bg-[#3D6B4A]/10 text-[#3D6B4A] dark:text-[#5C8F6C] border-[#3D6B4A]/30",
    dark: "bg-black text-white border-white/20 dark:bg-white/10 dark:text-white",
  };

  const shimmerColors = {
    flame: "via-[#FF3D1F]/25",
    gold: "via-[#F0C040]/30",
    bamboo: "via-[#3D6B4A]/25",
    dark: "via-white/20",
  };

  return (
    <span
      className={cn(
        "relative inline-flex items-center overflow-hidden rounded-full border font-bold uppercase tracking-wider select-none",
        sizeStyles[size],
        variantStyles[variant],
        className
      )}
      {...props}
    >
      <span className="relative z-10 flex items-center gap-1.5">{children || text}</span>
      {/* Traveling Shimmer Lightbeam */}
      <span
        className={cn(
          "pointer-events-none absolute inset-0 -translate-x-full animate-[shimmer_2.5s_infinite] bg-gradient-to-r from-transparent to-transparent",
          shimmerColors[variant]
        )}
      />
    </span>
  );
}

export default ShimmerBadge;
