"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { motion } from "framer-motion";
import { Home, CalendarDays, Sparkles, Heart, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

// Routes that have their OWN app chrome (dashboard bottom bar) or are auth flows.
const HIDE_PREFIXES = [
  "/dashboard",
  "/organizer",
  "/admin",
  "/professional", // dashboard (NOT /professionals)
  "/scan",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify",
  "/auth",
];

const TABS = [
  { name: "Home", href: "/", icon: Home, exact: true },
  { name: "Events", href: "/events", icon: CalendarDays },
  { name: "Pros", href: "/professionals", icon: Sparkles },
  { name: "Saved", href: "/dashboard/saved", icon: Heart },
  { name: "Account", href: "/dashboard", icon: UserRound },
];

export default function PublicTabBar() {
  const pathname = usePathname();
  const hidden =
    HIDE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));

  useEffect(() => {
    document.body.classList.toggle("has-public-tabbar", !hidden);
    return () => document.body.classList.remove("has-public-tabbar");
  }, [hidden]);

  if (hidden) return null;

  const isActive = (t: (typeof TABS)[number]) =>
    t.exact ? pathname === t.href : pathname.startsWith(t.href);

  return (
    <nav
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#80B0EC] dark:border-white/10 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-xl"
      aria-label="Primary"
    >
      <div className="flex items-stretch">
        {TABS.map((tab) => {
          const active = isActive(tab);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="press relative flex-1 flex flex-col items-center justify-center gap-1 pt-2.5 pb-2"
            >
              {active && (
                <motion.span
                  layoutId="publicTabIndicator"
                  className="absolute top-0 h-[3px] w-9 rounded-full bg-indigo-500"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
                />
              )}
              <Icon
                className={cn(
                  "w-[22px] h-[22px] transition-colors duration-150",
                  active ? "text-indigo-500" : "text-zinc-400 dark:text-zinc-500"
                )}
              />
              <span
                className={cn(
                  "text-[10px] font-bold tracking-tight transition-colors duration-150",
                  active ? "text-indigo-500" : "text-zinc-500 dark:text-zinc-400"
                )}
              >
                {tab.name}
              </span>
            </Link>
          );
        })}
      </div>
      <div className="pb-safe" />
    </nav>
  );
}
