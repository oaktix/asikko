"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Ticket,
  Heart,
  Settings,
  Calendar,
  ScanLine,
  Wallet,
  ShieldCheck,
  Menu,
  Briefcase,
  Image as ImageIcon,
  MessageSquare,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Role = "user" | "vendor" | "admin" | "super_admin" | "staff" | "professional";
type Tab = { name: string; href: string; icon: React.ElementType; exact?: boolean };

const TABS: Record<Role, Tab[]> = {
  user: [
    { name: "Home", href: "/dashboard", icon: LayoutDashboard, exact: true },
    { name: "Tickets", href: "/dashboard/tickets", icon: Ticket },
    { name: "Saved", href: "/dashboard/saved", icon: Heart },
    { name: "Settings", href: "/dashboard/settings", icon: Settings },
  ],
  vendor: [
    { name: "Overview", href: "/organizer", icon: LayoutDashboard, exact: true },
    { name: "Events", href: "/organizer/events", icon: Calendar },
    { name: "Scan", href: "/scan", icon: ScanLine },
    { name: "Finances", href: "/organizer/finances", icon: Wallet },
  ],
  admin: [
    { name: "Health", href: "/admin", icon: LayoutDashboard, exact: true },
    { name: "Events", href: "/admin/events", icon: Calendar },
    { name: "Txns", href: "/admin/transactions", icon: Wallet },
    { name: "KYC", href: "/admin/kyc", icon: ShieldCheck },
  ],
  super_admin: [
    { name: "Health", href: "/admin", icon: LayoutDashboard, exact: true },
    { name: "Events", href: "/admin/events", icon: Calendar },
    { name: "Txns", href: "/admin/transactions", icon: Wallet },
    { name: "KYC", href: "/admin/kyc", icon: ShieldCheck },
  ],
  staff: [{ name: "Scan", href: "/scan", icon: ScanLine, exact: true }],
  professional: [
    { name: "Profile", href: "/professional", icon: Briefcase, exact: true },
    { name: "Portfolio", href: "/professional/portfolio", icon: ImageIcon },
    { name: "Inquiries", href: "/professional/inquiries", icon: MessageSquare },
    { name: "Settings", href: "/professional/settings", icon: Settings },
  ],
};

export default function BottomTabBar({
  role,
  onMore,
}: {
  role: Role;
  onMore: () => void;
}) {
  const pathname = usePathname();
  const tabs = TABS[role] ?? TABS.user;
  const showMore = role !== "staff";

  const isActive = (tab: Tab) =>
    tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);

  return (
    <nav
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#E0DAD0] dark:border-white/10 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-xl"
      aria-label="Primary"
    >
      <div className="flex items-stretch">
        {tabs.map((tab) => {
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
                  layoutId="bottomTabIndicator"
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

        {showMore && (
          <button
            type="button"
            onClick={onMore}
            className="press relative flex-1 flex flex-col items-center justify-center gap-1 pt-2.5 pb-2"
            aria-label="More"
          >
            <Menu className="w-[22px] h-[22px] text-zinc-400 dark:text-zinc-500" />
            <span className="text-[10px] font-bold tracking-tight text-zinc-500 dark:text-zinc-400">
              More
            </span>
          </button>
        )}
      </div>
      {/* Safe-area spacer for home-indicator devices */}
      <div className="pb-safe" />
    </nav>
  );
}
