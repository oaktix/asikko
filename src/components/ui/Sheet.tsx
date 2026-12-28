"use client";

import * as React from "react";
import { Drawer } from "vaul";
import { cn } from "@/lib/utils";

/**
 * Bottom sheet / drawer with native drag-to-dismiss + momentum (Vaul).
 * Matches the app-feel motion philosophy out of the box.
 */
export function Sheet({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  className,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <Drawer.Trigger asChild>{trigger}</Drawer.Trigger> : null}
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
        <Drawer.Content
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 mt-24 flex max-h-[92dvh] flex-col rounded-t-3xl border-t border-[#E0DAD0] bg-[#F5F0E8] outline-none dark:border-white/10 dark:bg-zinc-950",
            className
          )}
        >
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          {title ? (
            <Drawer.Title className="px-6 pt-4 font-heading text-lg font-extrabold text-zinc-900 dark:text-zinc-100">
              {title}
            </Drawer.Title>
          ) : null}
          {description ? (
            <Drawer.Description className="px-6 pt-1 text-sm text-zinc-500">
              {description}
            </Drawer.Description>
          ) : null}
          <div className="overflow-y-auto px-6 pb-[calc(1.5rem+var(--safe-bottom))] pt-4">
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export default Sheet;
