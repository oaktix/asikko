"use client";

import { useState } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import { Sidebar } from "./Sidebar";
import BottomTabBar from "./BottomTabBar";
import { Menu, X } from "lucide-react";
import Link from "next/link";

interface ResponsiveLayoutProps {
  role: "user" | "vendor" | "admin" | "super_admin" | "staff" | "professional";
  children: React.ReactNode;
}

export default function ResponsiveLayout({ role, children }: ResponsiveLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="flex h-screen bg-[#F5F0E8] dark:bg-zinc-950 overflow-hidden relative">
      {/* Desktop Sidebar (hidden on mobile, visible on lg) */}
      <div className="hidden lg:block h-full shrink-0">
        <Sidebar role={role} />
      </div>

      {/* Mobile Drawer Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop overlay */}
          <div 
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity" 
            onClick={() => setIsSidebarOpen(false)}
          />

          {/* Sliding Content Container */}
          <div className="relative flex w-full max-w-xs flex-col bg-white dark:bg-zinc-950 h-full animate-slide-in shadow-2xl">
            {/* Close Button Inside Drawer */}
            <div className="absolute top-4 right-4 z-50">
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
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
        <header className="lg:hidden w-full h-16 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-xl border-b border-[#E0DAD0] dark:border-white/5 flex items-center justify-between px-6 shrink-0 z-30 relative">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-black via-orange-500 to-green-500 dark:hidden" />
          <Link href="/" className="flex items-center">
            <BrandLogo className="h-7 w-auto object-contain" />
          </Link>

          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-[#E0DAD0] dark:border-white/10 transition-all"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Children Container */}
        <main className="flex-1 overflow-y-auto px-4 pt-4 pb-[calc(5.5rem+var(--safe-bottom))] md:px-8 md:pt-8 lg:pb-8 relative bg-[#F5F0E8] dark:bg-zinc-950 text-[#1A1A1A] dark:text-zinc-100">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-black via-orange-500 to-green-500 dark:hidden hidden lg:block" />
          {/* Ambient glow background — rendered as a soft radial gradient rather
              than a blurred solid. A large filter:blur() (blur-[80px]/[120px]) on
              an element inside this overflow-y-auto container triggers GPU
              compositing pixel-corruption/streaking on some mobile browsers
              (Android Chrome/WebKit). A radial-gradient produces the same ambient
              glow with no filter, so it composites cleanly on every device. */}
          <div
            className="absolute top-0 right-0 w-[300px] md:w-[500px] h-[300px] md:h-[500px] rounded-full pointer-events-none -z-10"
            style={{
              background:
                "radial-gradient(circle, rgba(79,70,229,0.10) 0%, rgba(79,70,229,0.04) 42%, transparent 70%)",
            }}
          />
          <div className="max-w-7xl mx-auto h-full">
            {children}
          </div>
        </main>
      </div>

      {/* Native-style bottom tab bar (mobile only) */}
      <BottomTabBar role={role} onMore={() => setIsSidebarOpen(true)} />
    </div>
  );
}
