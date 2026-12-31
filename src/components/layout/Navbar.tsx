"use client";

import { useState, useEffect } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import Link from "next/link";
import {
  HiChevronDown,
  HiBars3,
  HiXMark,
  HiRocketLaunch,
  HiWallet,
  HiBriefcase,
  HiUserGroup,
  HiPaperAirplane,
  HiShare,
  HiSquares2X2,
  HiArrowRightOnRectangle,
  HiTicket,
  HiGift,
  HiGlobeAlt,
  HiTruck,
  HiCodeBracket,
  HiSparkles,
} from "react-icons/hi2";
import { createClient } from "@/lib/supabase/client";
import { clearAllLocalData } from "@/lib/mobile/security/wipe";

interface NavbarProps {
  theme?: "light" | "dark" | "transparent";
  user?: { id: string; email?: string } | null;
}

export default function Navbar({ theme = "light", user = null }: NavbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [offersOpen, setOffersOpen] = useState(false);
  const [offersMobileOpen, setOffersMobileOpen] = useState(false);
  const supabase = createClient();

  const offerLinks = [
    { href: "/flexpay", label: "FlexPay", desc: "Reserve now. Pay your way in installments.", Icon: HiWallet },
    { href: "/amplify", label: "Amplify", desc: "Promote events & earn direct commissions.", Icon: HiRocketLaunch },
    { href: "/features/group-orders", label: "Group Orders", desc: "One order. Split tickets with your whole crew.", Icon: HiUserGroup },
    { href: "/features/ticket-transfers", label: "Ticket Transfers", desc: "Instant secure attendee transfers.", Icon: HiPaperAirplane },
    { href: "/features/sponsored-tickets", label: "Sponsored Tickets", desc: "Pay for a block. Share one free link.", Icon: HiGift },
    { href: "/features/transport-routes", label: "Transport Websites", desc: "Your route online, with live departures.", Icon: HiTruck },
  { href: "/features/event-websites", label: "Event Websites", desc: "A website for your event or route, no code.", Icon: HiGlobeAlt },
    { href: "/features/website-embed", label: "Website Embed", desc: "Sell tickets on your own site.", Icon: HiCodeBracket },
    { href: "/features/ai-flyer", label: "AI Flyer Import", desc: "Turn a flyer into an event page.", Icon: HiSparkles },
    { href: "/tickets/recover", label: "Recover Tickets", desc: "Lost your ticket? Instant verification resend.", Icon: HiTicket },
    { href: "/professionals", label: "Professionals Hub", desc: "Hire vetted staging, sound & event pros.", Icon: HiBriefcase },
  ];

  const handleSignOut = () => {
    void supabase.auth.signOut().catch(() => {});
    void clearAllLocalData().finally(() => {
      window.location.href = "/auth/signout";
    });
  };

  const isTransparent = theme === "transparent";
  const isDarkTheme = theme === "dark";

  useEffect(() => {
    document.body.classList.toggle("asikko-nav-open", isOpen);
    return () => document.body.classList.remove("asikko-nav-open");
  }, [isOpen]);

  return (
    <header className="relative w-full">
      {/* Revolut-Standard 64px Floating Pill Header */}
      <nav
        className={`fixed top-0 w-full z-50 h-16 transition-colors duration-200 border-b flex items-center justify-between px-6 md:px-10 ${
          isTransparent
            ? "bg-transparent border-white/10 text-white"
            : isDarkTheme
            ? "bg-black/90 backdrop-blur-xl border-white/[0.08] text-white"
            : "bg-[#F5F0E8]/90 dark:bg-black/90 backdrop-blur-xl border-black/[0.08] dark:border-white/[0.08] text-zinc-900 dark:text-white"
        }`}
      >
        {/* Left: Brand Wordmark */}
        <Link href="/" className="flex items-center gap-2 group shrink-0">
          {isTransparent || isDarkTheme ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src="/logo-light.png"
              alt="ASIKKO"
              className="h-7 w-auto group-hover:opacity-90 transition-opacity object-contain"
            />
          ) : (
            <BrandLogo className="h-7 w-auto group-hover:opacity-90 transition-opacity object-contain" />
          )}
        </Link>

        {/* Center: Editorial Navigation Links */}
        <div
          className={`hidden md:flex items-center gap-7 text-[14px] font-semibold tracking-normal ${
            isTransparent || isDarkTheme ? "text-zinc-300" : "text-zinc-600 dark:text-zinc-300"
          }`}
        >
          <Link
            href="/events"
            className="hover:text-black dark:hover:text-white transition-colors"
          >
            Explore Events
          </Link>

          {/* Do More Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setOffersOpen(true)}
            onMouseLeave={() => setOffersOpen(false)}
          >
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={offersOpen}
              onClick={() => setOffersOpen((v) => !v)}
              className="flex items-center gap-1.5 hover:text-black dark:hover:text-white transition-colors cursor-pointer py-2"
            >
              <span>Platform</span>
              <HiChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${offersOpen ? "rotate-180" : ""}`}
              />
            </button>

            {offersOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full pt-2 w-80 z-50">
                <div className="rounded-[20px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#16181A]/95 backdrop-blur-2xl p-2 shadow-xl shadow-black/10">
                  {offerLinks.map(({ href, label, desc, Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setOffersOpen(false)}
                      className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors group"
                    >
                      <Icon className="w-5 h-5 text-[#FF3D1F] shrink-0 mt-0.5 group-hover:scale-105 transition-transform" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-zinc-900 dark:text-white">
                          {label}
                        </span>
                        <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">
                          {desc}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <Link href="/categories" className="hover:text-black dark:hover:text-white transition-colors">
            Categories
          </Link>
          <Link href="/vendors" className="hover:text-black dark:hover:text-white transition-colors">
            Organizers
          </Link>
          <Link href="/professionals" className="hover:text-black dark:hover:text-white transition-colors">
            Professionals
          </Link>
          <Link href="/pricing" className="hover:text-black dark:hover:text-white transition-colors">
            Pricing
          </Link>
        </div>

        {/* Right: Revolut High-Contrast Pill Actions */}
        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <Link
                href="/organizer/events"
                className="btn-pill text-xs px-4 h-9 border border-black/10 dark:border-white/15 text-zinc-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors gap-1.5"
              >
                <HiSquares2X2 className="w-3.5 h-3.5 text-[#FF3D1F]" />
                <span>Dashboard</span>
              </Link>
              <button
                onClick={handleSignOut}
                className="btn-pill text-xs px-3 h-9 text-zinc-500 hover:text-black dark:hover:text-white transition-colors cursor-pointer"
                aria-label="Sign Out"
              >
                <HiArrowRightOnRectangle className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="btn-pill text-xs font-semibold px-4 h-9 text-zinc-700 dark:text-zinc-300 hover:text-black dark:hover:text-white transition-colors"
              >
                Log In
              </Link>

              {/* Revolut Primary Pill: White on Dark Canvas, Dark on Light Canvas */}
              <Link
                href="/signup"
                className={`btn-pill text-xs px-5 h-9 font-semibold transition-all shadow-sm ${
                  isTransparent || isDarkTheme
                    ? "bg-white text-black hover:bg-zinc-200"
                    : "bg-black text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
                }`}
              >
                Start Selling
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger Toggle */}
        <div className="flex md:hidden items-center gap-3">
          {!user && (
            <Link
              href="/login"
              className="text-xs font-semibold px-3 py-1.5 rounded-full border border-black/10 dark:border-white/15 min-h-[36px] flex items-center"
            >
              Sign In
            </Link>
          )}
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Toggle menu"
          >
            {isOpen ? <HiXMark className="w-6 h-6" /> : <HiBars3 className="w-6 h-6" />}
          </button>
        </div>
      </nav>

      {/* Mobile Full-Bleed Menu Drawer */}
      {isOpen && (
        <div className="fixed inset-0 top-16 z-40 bg-black/95 backdrop-blur-2xl text-white flex flex-col justify-between p-6 overflow-y-auto animate-fade-up pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
          <div className="space-y-4 pt-4">
            <Link
              href="/events"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] flex items-center text-2xl font-bold font-heading hover:text-[#FF3D1F] transition-colors"
            >
              Explore Events
            </Link>

            <div>
              <button
                onClick={() => setOffersMobileOpen(!offersMobileOpen)}
                className="w-full min-h-[44px] flex items-center justify-between text-2xl font-bold font-heading hover:text-[#FF3D1F] transition-colors cursor-pointer"
              >
                <span>Platform Offerings</span>
                <HiChevronDown className={`w-5 h-5 transition-transform ${offersMobileOpen ? "rotate-180" : ""}`} />
              </button>
              {offersMobileOpen && (
                <div className="mt-2 pl-4 space-y-2 border-l border-white/10">
                  {offerLinks.map(({ href, label, Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setIsOpen(false)}
                      className="flex items-center gap-3 text-base text-zinc-300 hover:text-white py-2 min-h-[44px]"
                    >
                      <Icon className="w-4 h-4 text-[#FF3D1F]" />
                      <span>{label}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <Link
              href="/categories"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] flex items-center text-2xl font-bold font-heading hover:text-[#FF3D1F] transition-colors"
            >
              Categories
            </Link>
            <Link
              href="/vendors"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] flex items-center text-2xl font-bold font-heading hover:text-[#FF3D1F] transition-colors"
            >
              Organizers
            </Link>
            <Link
              href="/professionals"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] flex items-center text-2xl font-bold font-heading hover:text-[#FF3D1F] transition-colors"
            >
              Professionals Hub
            </Link>
            <Link
              href="/pricing"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] flex items-center text-2xl font-bold font-heading hover:text-[#FF3D1F] transition-colors"
            >
              Pricing & Fees
            </Link>
          </div>

          <div className="pt-8 border-t border-white/10 space-y-3">
            {user ? (
              <>
                <Link
                  href="/organizer/events"
                  onClick={() => setIsOpen(false)}
                  className="w-full h-12 rounded-full bg-white text-black font-semibold flex items-center justify-center gap-2"
                >
                  <HiSquares2X2 className="w-4 h-4 text-[#FF3D1F]" />
                  <span>Go to Dashboard</span>
                </Link>
                <button
                  onClick={() => {
                    setIsOpen(false);
                    handleSignOut();
                  }}
                  className="w-full h-12 rounded-full border border-white/20 text-zinc-300 font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <HiArrowRightOnRectangle className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/signup"
                  onClick={() => setIsOpen(false)}
                  className="w-full h-12 rounded-full bg-white text-black font-semibold flex items-center justify-center text-sm"
                >
                  Start Selling
                </Link>
                <Link
                  href="/login"
                  onClick={() => setIsOpen(false)}
                  className="w-full h-12 rounded-full border border-white/20 text-white font-semibold flex items-center justify-center text-sm"
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
