"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Home, CalendarDays, Sparkles, UserRound, Crown, Users, Wallet, Zap, X, Gift, Globe } from "lucide-react";
import { cn } from "@/lib/utils";

const HIDE_PREFIXES = [
  "/dashboard",
  "/organizer",
  "/admin",
  "/professional",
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
  // Center Crown FAB goes between Events and Pros
  { name: "Pros", href: "/professionals", icon: Sparkles },
  { name: "Account", href: "/dashboard", icon: UserRound },
];

export default function PublicTabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [hubOpen, setHubOpen] = useState(false);

  const hidden =
    HIDE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/")) ||
    // Event pages have their own fixed "Get Tickets" bar in the same place.
    /^\/events\/[^/]+$/.test(pathname);

  useEffect(() => {
    document.body.classList.toggle("has-public-tabbar", !hidden);
    return () => document.body.classList.remove("has-public-tabbar");
  }, [hidden]);

  if (hidden) return null;

  const isActive = (t: (typeof TABS)[number]) =>
    t.exact ? pathname === t.href : pathname.startsWith(t.href);

  const triggerHaptic = () => {
    if (typeof window !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate(12); } catch { /* noop */ }
    }
  };

  const handleHubSelect = (href: string) => {
    triggerHaptic();
    setHubOpen(false);
    router.push(href);
  };

  return (
    <>
      {/* Asikko Dynamic Island Quick Hub Drawer */}
      <AnimatePresence>
        {hubOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex items-end justify-center pb-[calc(6rem+var(--safe-bottom))] px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setHubOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              transition={{ type: "spring", bounce: 0.25, duration: 0.35 }}
              className="relative w-full max-w-sm bg-[#0D0D0D] border border-white/15 rounded-3xl p-5 shadow-2xl shadow-[#F0C040]/10 text-white overflow-hidden z-10"
            >
              <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[#F0C040] text-[#0D0D0D] flex items-center justify-center font-black">
                    <Crown className="w-4 h-4 fill-current" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold font-heading">Asikko Crown Hub</h3>
                    <p className="text-[10px] text-zinc-400">Quick event shortcuts</p>
                  </div>
                </div>
                <button
                  onClick={() => setHubOpen(false)}
                  aria-label="Close hub"
                  className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => handleHubSelect("/events")}
                  className="press flex flex-col items-start p-3 rounded-2xl bg-white/5 hover:bg-[#FF3D1F]/20 border border-white/10 hover:border-[#FF3D1F]/40 transition-all text-left group"
                >
                  <Users className="w-5 h-5 text-[#FF3D1F] mb-1.5 group-hover:scale-110 transition-transform" />
                  <span className="text-xs font-bold block text-white">Group Split</span>
                  <span className="text-[10px] text-zinc-400 block">Buy with friends</span>
                </button>

                <button
                  onClick={() => handleHubSelect("/flexpay")}
                  className="press flex flex-col items-start p-3 rounded-2xl bg-white/5 hover:bg-[#F0C040]/20 border border-white/10 hover:border-[#F0C040]/40 transition-all text-left group"
                >
                  <Wallet className="w-5 h-5 text-[#F0C040] mb-1.5 group-hover:scale-110 transition-transform" />
                  <span className="text-xs font-bold block text-white">FlexPay</span>
                  <span className="text-[10px] text-zinc-400 block">Reserve & installment</span>
                </button>

                <button
                  onClick={() => handleHubSelect("/amplify")}
                  className="press flex flex-col items-start p-3 rounded-2xl bg-white/5 hover:bg-[#3D6B4A]/20 border border-white/10 hover:border-[#3D6B4A]/40 transition-all text-left group"
                >
                  <Zap className="w-5 h-5 text-[#3D6B4A] mb-1.5 group-hover:scale-110 transition-transform" />
                  <span className="text-xs font-bold block text-white">Amplify</span>
                  <span className="text-[10px] text-zinc-400 block">Promote & earn</span>
                </button>

                <button
                  onClick={() => handleHubSelect("/professionals")}
                  className="press flex flex-col items-start p-3 rounded-2xl bg-white/5 hover:bg-white/15 border border-white/10 transition-all text-left group"
                >
                  <Sparkles className="w-5 h-5 text-gold-400 mb-1.5 group-hover:scale-110 transition-transform" />
                  <span className="text-xs font-bold block text-white">Hire Pros</span>
                  <span className="text-[10px] text-zinc-400 block">DJs, sound, caterers</span>
                </button>

                <button
                  onClick={() => handleHubSelect("/features/sponsored-tickets")}
                  className="press flex flex-col items-start p-3 rounded-2xl bg-white/5 hover:bg-white/15 border border-white/10 transition-all text-left"
                >
                  <Gift className="w-5 h-5 text-[#FF3D1F] mb-1.5" />
                  <span className="text-xs font-bold block text-white">Sponsor Tickets</span>
                  <span className="text-[10px] text-zinc-400 block">Gift with one link</span>
                </button>

                <button
                  onClick={() => handleHubSelect("/features/event-websites")}
                  className="press flex flex-col items-start p-3 rounded-2xl bg-white/5 hover:bg-white/15 border border-white/10 transition-all text-left"
                >
                  <Globe className="w-5 h-5 text-[#F0C040] mb-1.5" />
                  <span className="text-xs font-bold block text-white">Event Websites</span>
                  <span className="text-[10px] text-zinc-400 block">Build yours, no code</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <nav
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#E0DAD0]/80 dark:border-white/10 bg-[#F5F0E8]/90 dark:bg-[#0D0D0D]/90 backdrop-blur-2xl"
        aria-label="Primary"
      >
        <div className="flex items-center justify-around">
          {TABS.slice(0, 2).map((tab) => {
            const active = isActive(tab);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                onClick={triggerHaptic}
                className="press relative flex-1 flex flex-col items-center justify-center gap-1 pt-2.5 pb-2"
              >
                {active && (
                  <motion.span
                    layoutId="publicTabIndicator"
                    className="absolute top-0 h-[3px] w-9 rounded-full bg-[#FF3D1F]"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                  />
                )}
                <Icon
                  className={cn(
                    "w-[22px] h-[22px] transition-colors duration-150",
                    active ? "text-[#FF3D1F]" : "text-zinc-500 dark:text-zinc-400"
                  )}
                />
                <span
                  className={cn(
                    "text-[10px] font-bold tracking-tight transition-colors duration-150",
                    active ? "text-[#FF3D1F]" : "text-zinc-500 dark:text-zinc-400"
                  )}
                >
                  {tab.name}
                </span>
              </Link>
            );
          })}

          {/* ASIKKO PANDA CROWN FAB */}
          <div className="relative -top-3 flex flex-col items-center justify-center px-2">
            <button
              onClick={() => {
                triggerHaptic();
                setHubOpen((v) => !v);
              }}
              aria-label="Asikko Hub"
              className="press w-12 h-12 rounded-full bg-gradient-to-tr from-[#0D0D0D] via-[#1A1A1A] to-[#FF3D1F] p-[2px] shadow-lg shadow-[#F0C040]/30 active:scale-95 transition-all"
            >
              <div className="w-full h-full rounded-full bg-[#0D0D0D] flex items-center justify-center text-[#F0C040]">
                <Crown className="w-5 h-5 fill-current animate-pulse" />
              </div>
            </button>
            <span className="text-[9px] font-extrabold text-[#F0C040] uppercase tracking-wider mt-0.5">
              Hub
            </span>
          </div>

          {TABS.slice(2).map((tab) => {
            const active = isActive(tab);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                onClick={triggerHaptic}
                className="press relative flex-1 flex flex-col items-center justify-center gap-1 pt-2.5 pb-2"
              >
                {active && (
                  <motion.span
                    layoutId="publicTabIndicator"
                    className="absolute top-0 h-[3px] w-9 rounded-full bg-[#FF3D1F]"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                  />
                )}
                <Icon
                  className={cn(
                    "w-[22px] h-[22px] transition-colors duration-150",
                    active ? "text-[#FF3D1F]" : "text-zinc-500 dark:text-zinc-400"
                  )}
                />
                <span
                  className={cn(
                    "text-[10px] font-bold tracking-tight transition-colors duration-150",
                    active ? "text-[#FF3D1F]" : "text-zinc-500 dark:text-zinc-400"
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
    </>
  );
}
