/* eslint-disable @next/next/no-img-element */
import * as React from "react";
import { cn } from "@/lib/utils";

/** Friendly empty/zero state featuring the KKo panda mark. */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "animate-fade-up flex flex-col items-center justify-center px-6 py-16 text-center",
        className
      )}
    >
      <div className="mb-5 grid h-20 w-20 place-items-center rounded-2xl bg-[#0D0D0D] shadow-sm">
        <img src="/favicon.svg" alt="" className="h-16 w-16" />
      </div>
      <h3 className="font-heading text-lg font-extrabold text-zinc-900 dark:text-zinc-100">
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export default EmptyState;
