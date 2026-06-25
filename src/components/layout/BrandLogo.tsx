/* eslint-disable @next/next/no-img-element */
import React from "react";

type BrandLogoProps = {
  className?: string;
  /**
   * "dark"  -> logo-header.png (dark-ink wordmark, for LIGHT backgrounds)
   * "light" -> logo-light.png  (ivory wordmark, for DARK / colour backgrounds)
   * "auto"  -> swaps automatically with the active colour theme (.dark)
   */
  variant?: "auto" | "light" | "dark";
  alt?: string;
};

/** ASIKKO logo lockup (panda mark + wordmark) with theme-aware colour. */
export default function BrandLogo({
  className = "",
  variant = "auto",
  alt = "ASIKKO",
}: BrandLogoProps) {
  if (variant === "dark") {
    return <img src="/logo-header.png" alt={alt} className={className} />;
  }
  if (variant === "light") {
    return <img src="/logo-light.png" alt={alt} className={className} />;
  }
  return (
    <>
      <img src="/logo-header.png" alt={alt} className={`${className} block dark:hidden`} />
      <img src="/logo-light.png" alt={alt} className={`${className} hidden dark:block`} />
    </>
  );
}
