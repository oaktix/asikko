"use client";

import { useState, useEffect } from "react";
import BrandLogo from "@/components/layout/BrandLogo";
import Link from "next/link";
import { HiChevronDown, HiChevronRight, HiBars3, HiXMark, HiRocketLaunch, HiWallet, HiBriefcase, HiUserGroup, HiPaperAirplane, HiShare, HiSquares2X2, HiArrowRightOnRectangle, HiTicket } from "react-icons/hi2";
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

  // Grouped under the "Do More" dropdown — Asikko's offerings beyond browsing events.
  const offerLinks = [
    { href: "/amplify", label: "Amplify", desc: "Promote events. Earn rewards.", Icon: HiRocketLaunch },
    { href: "/flexpay", label: "FlexPay", desc: "Reserve now. Pay your way.", Icon: HiWallet },
    { href: "/features/flexpay-chip-in", label: "FlexPay Chip-In", desc: "Let someone chip in toward your ticket.", Icon: HiShare },
    { href: "/features/group-orders", label: "Group Orders", desc: "One order. Your whole crew.", Icon: HiUserGroup },
    { href: "/features/ticket-transfers", label: "Ticket Transfers", desc: "Plans changed? Pass it on.", Icon: HiPaperAirplane },
    { href: "/tickets/recover", label: "Recover Tickets", desc: "Lost them? We'll resend.", Icon: HiTicket },
    { href: "/professionals", label: "Professionals", desc: "Hire vetted event pros.", Icon: HiBriefcase },
  ];

  const handleSignOut = () => {
    void supabase.auth.signOut().catch(() => {});
    void clearAllLocalData().finally(() => {
      window.location.href = "/auth/signout";
    });
  };

  const isTransparent = theme === "transparent";

  useEffect(() => {
    document.body.classList.toggle("asikko-nav-open", isOpen);
    return () => document.body.classList.remove("asikko-nav-open");
  }, [isOpen]);

  return (
    <header className="relative w-full">
      {/* Main Nav Container */}
      <nav
        className={`fixed top-0 w-full z-50 transition-all duration-300 border-b ${
          isTransparent
            ? "bg-transparent border-white/10 text-white"
            : "bg-[#F5F0E8]/80 dark:bg-[#0D0D0D]/80 backdrop-blur-2xl border-black/[0.06] dark:border-white/[0.08] text-zinc-900 dark:text-white"
        } px-6 py-4 flex items-center justify-between`}
      >
        <Link href="/" className="flex items-center gap-2 group">
          {isTransparent ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src="/logo-light.png" alt="ASIKKO" className="h-8 w-auto group-hover:scale-[1.02] transition-transform object-contain" />
          ) : (
            <BrandLogo className="h-8 w-auto group-hover:scale-[1.02] transition-transform object-contain" />
          )}
        </Link>

        {/* Desktop Links */}
        <div
          className={`hidden md:flex items-center gap-8 text-sm font-semibold tracking-tight ${
            isTransparent ? "text-zinc-200" : "text-zinc-600 dark:text-zinc-300"
          }`}
        >
          <Link href="/events" className="hover:text-[#FF3D1F] transition-colors">
            Browse Events
          </Link>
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
              className="flex items-center gap-1 hover:text-[#FF3D1F] transition-colors cursor-pointer"
            >
              Do More
              <HiChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${offersOpen ? "rotate-180" : ""}`}
              />
            </button>
            {offersOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full pt-3 w-72 z-50 animate-fade-up">
                <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-[#F5F0E8]/95 dark:bg-[#141414]/95 backdrop-blur-2xl shadow-2xl shadow-black/10 p-2">
                  {offerLinks.map(({ href, label, desc, Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setOffersOpen(false)}
                      className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    >
                      <Icon className="w-5 h-5 text-[#FF3D1F] shrink-0 mt-0.5" />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-zinc-800 dark:text-zinc-100">
                          {label}
                        </span>
                        <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 leading-snug">
                          {desc}
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
          <Link href="/categories" className="hover:text-[#FF3D1F] transition-colors">
            Categories
          </Link>
          <Link href="/vendors" className="hover:text-[#FF3D1F] transition-colors">
            Organisers
          </Link>
          <Link href="/about" className="hover:text-[#FF3D1F] transition-colors">
            About
          </Link>
          <Link href="/contact" className="hover:text-[#FF3D1F] transition-colors">
            Contact
          </Link>
        </div>

        {/* Desktop CTA / Auth */}
        <div className="hidden md:flex items-center gap-5">
          {user ? (
            <>
              <Link
                href="/professional"
                className="text-sm font-semibold transition-colors text-zinc-600 dark:text-zinc-300 hover:text-[#FF3D1F]"
              >
                Pro Dashboard
              </Link>
              <Link
                href="/organizer/events"
                className="text-sm font-semibold flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 hover:text-[#FF3D1F] transition-colors"
              >
                <HiSquares2X2 className="w-4 h-4 text-[#FF3D1F]" />
                Dashboard
              </Link>
              <button
                onClick={handleSignOut}
                className="text-sm font-semibold flex items-center gap-1.5 text-zinc-500 hover:text-[#FF3D1F] transition-colors cursor-pointer"
              >
                <HiArrowRightOnRectangle className="w-4 h-4" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/professionals/register"
                className="text-sm font-semibold transition-colors text-zinc-500 dark:text-zinc-400 hover:text-[#FF3D1F]"
              >
                Join as Pro
              </Link>
              <Link
                href="/login"
                className="text-sm font-semibold transition-colors text-zinc-700 dark:text-zinc-300 hover:text-[#FF3D1F]"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="press px-5 py-2.5 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white text-sm font-semibold transition-all shadow-lg shadow-[#FF3D1F]/20 active:scale-[0.97]"
              >
                List your event
              </Link>
            </>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-4">
          {!user && (
            <Link
              href="/signup"
              className="press px-4 py-2 rounded-full bg-[#FF3D1F] hover:bg-[#E02C10] text-white text-xs font-semibold transition-all shadow-md shadow-[#FF3D1F]/20"
            >
              List Event
            </Link>
          )}
          <button
            onClick={() => setIsOpen(!isOpen)}
            aria-label="Toggle menu"
            className={`p-2 rounded-xl transition-colors ${
              isTransparent ? "hover:bg-white/5 text-white" : "hover:bg-black/5 dark:hover:bg-white/5 text-zinc-950 dark:text-zinc-100"
            }`}
          >
            {isOpen ? <HiXMark className="w-6 h-6" /> : <HiBars3 className="w-6 h-6" />}
          </button>
        </div>
      </nav>

      {/* Mobile Drawer Overlay */}
      <div
        className={`fixed inset-0 z-40 transition-all duration-300 md:hidden ${
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsOpen(false)} />

        {/* Content Side Drawer */}
        <div
          className={`absolute right-0 top-0 h-full w-4/5 max-w-sm p-8 shadow-2xl transition-transform duration-300 flex flex-col justify-between ${
            isTransparent ? "bg-[#0D0D0D] text-white" : "bg-[#F5F0E8] dark:bg-[#0D0D0D] text-[#0D0D0D] dark:text-white"
          } ${isOpen ? "translate-x-0" : "translate-x-full"}`}
        >
          <div className="space-y-8 mt-12">
            <Link href="/" className="flex items-center gap-2" onClick={() => setIsOpen(false)}>
              {isTransparent ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src="/logo-light.png" alt="ASIKKO" className="h-7 w-auto object-contain" />
          ) : (
            <BrandLogo className="h-7 w-auto object-contain" />
          )}
            </Link>

            {/* Navigation links */}
            <div className="flex flex-col gap-6 text-base font-bold">
              <Link
                href="/events"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between hover:text-[#FF3D1F] transition-colors"
              >
                Browse Events <HiChevronRight className="w-4 h-4 text-zinc-400" />
              </Link>
              <div>
                <button
                  type="button"
                  onClick={() => setOffersMobileOpen((v) => !v)}
                  aria-expanded={offersMobileOpen}
                  className="w-full flex items-center justify-between hover:text-[#FF3D1F] transition-colors"
                >
                  Do More
                  <HiChevronDown
                    className={`w-4 h-4 text-zinc-400 transition-transform ${offersMobileOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {offersMobileOpen && (
                  <div className="mt-3 ml-1 flex flex-col gap-3 border-l border-[#FF3D1F]/30 dark:border-white/10 pl-4">
                    {offerLinks.map(({ href, label, Icon }) => (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setIsOpen(false)}
                        className="flex items-center gap-2 text-sm font-bold hover:text-[#FF3D1F] transition-colors"
                      >
                        <Icon className="w-4 h-4 text-[#FF3D1F]" /> {label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <Link
                href="/categories"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between hover:text-[#FF3D1F] transition-colors"
              >
                Categories <HiChevronRight className="w-4 h-4 text-zinc-400" />
              </Link>
              <Link
                href="/vendors"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between hover:text-[#FF3D1F] transition-colors"
              >
                Organisers <HiChevronRight className="w-4 h-4 text-zinc-400" />
              </Link>
              <Link
                href="/about"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between hover:text-[#FF3D1F] transition-colors"
              >
                About <HiChevronRight className="w-4 h-4 text-zinc-400" />
              </Link>
              <Link
                href="/contact"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between hover:text-[#FF3D1F] transition-colors"
              >
                Contact <HiChevronRight className="w-4 h-4 text-zinc-400" />
              </Link>
            </div>
          </div>

          {/* Bottom actions inside drawer */}
          <div className="space-y-4 pt-6 border-t border-zinc-200/50 dark:border-white/10">
            {user ? (
              <>
                <Link
                  href="/professional"
                  onClick={() => setIsOpen(false)}
                  className={`w-full py-3.5 rounded-xl border font-bold text-center block transition-all border-[#FF3D1F]/30 text-[#FF3D1F] hover:bg-[#FF3D1F]/5`}
                >
                  Pro Dashboard
                </Link>
                <Link
                  href="/organizer/events"
                  onClick={() => setIsOpen(false)}
                  className="press w-full py-3.5 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-center block transition-all shadow-md shadow-[#FF3D1F]/20"
                >
                  Go to Dashboard
                </Link>
                <button
                  onClick={() => {
                    handleSignOut();
                    setIsOpen(false);
                  }}
                  className={`w-full py-3.5 rounded-xl border font-bold text-center block transition-all border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-white hover:bg-zinc-100 dark:hover:bg-white/5`}
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/professionals/register"
                  onClick={() => setIsOpen(false)}
                  className={`w-full py-3.5 rounded-xl border font-bold text-center block transition-all border-[#FF3D1F]/30 text-[#FF3D1F] hover:bg-[#FF3D1F]/5`}
                >
                  Join as Professional
                </Link>
                <Link
                  href="/login"
                  onClick={() => setIsOpen(false)}
                  className={`w-full py-3.5 rounded-xl border font-bold text-center block transition-all border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-white hover:bg-zinc-100 dark:hover:bg-white/5`}
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setIsOpen(false)}
                  className="press w-full py-3.5 rounded-xl bg-[#FF3D1F] hover:bg-[#E02C10] text-white font-bold text-center block transition-all shadow-md shadow-[#FF3D1F]/20"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
