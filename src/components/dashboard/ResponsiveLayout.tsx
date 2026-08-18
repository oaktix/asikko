"use client";

import { useState } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import { Sidebar } from "./Sidebar";
import BottomTabBar from "./BottomTabBar";
import EnableNotificationsPrompt from "@/components/mobile/EnableNotificationsPrompt";
import { HiBars3, HiXMark } from "react-icons/hi2";
import Link from "next/link";

interface ResponsiveLayoutProps {
  role: "user" | "vendor" | "admin" | "super_admin" | "staff" | "professional";
  children: React.ReactNode;
}

export default function ResponsiveLayout({ role, children }: ResponsiveLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen bg-[#F5F0E8] dark:bg-[#0D0D0D] overflow-hidden relative">
      {/* Desktop Sidebar (hidden on mobile, visible on lg) */}
      <div className="hidden lg:block h-full shrink-0">
        <Sidebar role={role} />
      </div>

      {/* Mobile Drawer Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex animate-fade-up">
          {/* Backdrop overlay */}
          <div 
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={() => setIsSidebarOpen(false)}
          />

          {/* Sliding Content Container */}
          <div className="relative flex w-full max-w-xs flex-col bg-[#F5F0E8] dark:bg-[#141414] h-full shadow-2xl">
            {/* Close Button Inside Drawer */}
            <div className="absolute top-4 right-4 z-50">
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="p-2 rounded-xl bg-black/5 dark:bg-white/5 hover:bg-black/10 text-zinc-600 dark:text-zinc-400"
                aria-label="Close menu"
              >
                <HiXMark className="w-5 h-5" />
              </button>
            </div>

            {/* Sidebar content */}
            <div className="h-full overflow-y-auto">
              <Sidebar role={role} />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Mobile Header Bar (hidden on desktop) */}
        <header className="lg:hidden w-full h-16 bg-[#F5F0E8]/80 dark:bg-[#0D0D0D]/80 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between px-6 shrink-0 z-30 relative">
          <Link href="/" className="flex items-center">
            <BrandLogo className="h-7 w-auto object-contain" />
          </Link>

          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-zinc-800 dark:text-zinc-200 border border-black/[0.06] dark:border-white/[0.08] transition-all"
            aria-label="Open menu"
          >
            <HiBars3 className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Children Container */}
        <main className="flex-1 overflow-y-auto px-4 pt-4 pb-[calc(5.5rem+var(--safe-bottom))] md:px-8 md:pt-8 lg:pb-8 relative bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100">
          
          {/* Subtle Ambient Apple Glow Spheres */}
          <div
            className="absolute top-0 right-0 w-[400px] h-[400px] rounded-full pointer-events-none -z-10"
            style={{
              background:
                "radial-gradient(circle, rgba(254,91,58,0.06) 0%, rgba(151,110,254,0.04) 50%, transparent 70%)",
            }}
          />
          <div className="max-w-7xl mx-auto h-full animate-fade-up">
            {children}
          </div>
        </main>
      </div>

      {/* Native-style bottom tab bar (mobile only) */}
      <BottomTabBar role={role} onMore={() => setIsSidebarOpen(true)} />

      {/* One-tap push opt-in for signed-in users */}
      <EnableNotificationsPrompt />
    </div>
  );
}
