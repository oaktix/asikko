import * as React from "react";
import { cn } from "@/lib/utils";

/** Content-shaped loading placeholder with shimmer (see .skeleton in globals.css). */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("skeleton", className)} aria-hidden {...props} />;
}

export default Skeleton;
