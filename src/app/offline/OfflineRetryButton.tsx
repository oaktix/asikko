"use client";

import { RefreshCw } from "lucide-react";
import Button from "@/components/ui/Button";

/** Client retry control for the offline fallback page. */
export default function OfflineRetryButton() {
  return (
    <Button
      variant="flame"
      onClick={() => {
        if (typeof window !== "undefined") window.location.reload();
      }}
    >
      <RefreshCw className="h-4 w-4" aria-hidden />
      Try again
    </Button>
  );
}
