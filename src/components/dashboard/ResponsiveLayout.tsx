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
    <div className="flex h-dvh bg-[#000000] text-white overflow-hidden relative selection:bg-[#FF3D1F] selection:text-white">
      {/* Desktop Sidebar (hidden on mobile, visible on lg) */}
      <div className="hidden lg:block h-full shrink-0">
        <Sidebar role={role} />
      </div>

      {/* Mobile Drawer Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop overlay */}
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
            onClick={() => setIsSidebarOpen(false)}
          />

          {/* Sliding Content Container */}
          <div
            data-lenis-prevent="true"
            className="relative flex w-full max-w-xs flex-col bg-[#000000] border-r border-white/10 h-full shadow-2xl"
          >
            {/* Close Button Inside Drawer */}
            <div className="absolute top-4 right-4 z-50">
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
                aria-label="Close menu"
              >
                <HiXMark className="w-5 h-5" />
              </button>
            </div>

            {/* Sidebar content */}
            <div className="h-full overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
              <Sidebar role={role} />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Mobile Header Bar (hidden on desktop) */}
        <header className="lg:hidden w-full h-[calc(4rem+var(--safe-top))] pt-safe bg-[#000000] border-b border-white/10 flex items-center justify-between px-6 shrink-0 z-30 relative">
          <Link href="/" className="flex items-center" aria-label="Home">
            <BrandLogo className="h-7 w-auto object-contain" />
          </Link>

          <button
            onClick={() => setIsSidebarOpen(true)}
            className="w-11 h-11 rounded-full bg-white/5 hover:bg-white/10 text-white border border-white/10 flex items-center justify-center transition-all cursor-pointer"
            aria-label="Open menu"
          >
            <HiBars3 className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Children Container */}
        <main 
          data-lenis-prevent="true"
          className="flex-1 overflow-y-auto px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:px-8 md:pt-8 lg:pb-8 relative bg-[#000000] text-zinc-100"
        >
          <div className="max-w-7xl mx-auto h-full">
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
