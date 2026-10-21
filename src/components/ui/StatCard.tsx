"use client";

import React from "react";
import Link from "next/link";
import { SpotlightCard } from "./SpotlightCard";
import { RollingNumber } from "./RollingNumber";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  caption?: React.ReactNode;
  icon?: React.ElementType;
  badge?: React.ReactNode;
  href?: string;
  className?: string;
  valueColor?: string;
}

export function StatCard({
  label,
  value,
  prefix = "",
  suffix = "",
  caption,
  icon: Icon,
  badge,
  href,
  className = "",
  valueColor = "text-zinc-900 dark:text-white",
}: StatCardProps) {
  const content = (
    <SpotlightCard
      className={cn(
        "p-6 flex flex-col justify-between group transition-all duration-200 select-none",
        href && "hover:border-[#FF3D1F]/40 active:scale-[0.99] cursor-pointer",
        className
      )}
      spotlightColor="rgba(255, 61, 31, 0.08)"
    >
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {label}
          </span>
          <div className="flex items-center gap-2">
            {badge}
            {Icon && (
              <span className="p-2 rounded-full bg-black/5 dark:bg-white/5 text-zinc-700 dark:text-zinc-300 group-hover:text-[#FF3D1F] transition-colors">
                <Icon className="w-4 h-4" />
              </span>
            )}
          </div>
        </div>

        <div className={cn("stat-metric mb-2", valueColor)}>
          <RollingNumber target={value} prefix={prefix} suffix={suffix} />
        </div>
      </div>

      {caption && (
        <div className="mt-3 pt-3 border-t border-black/[0.04] dark:border-white/[0.06] text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
          {caption}
        </div>
      )}
    </SpotlightCard>
  );

  if (href) {
    return <Link href={href} className="block no-underline">{content}</Link>;
  }

  return content;
}

export default StatCard;
