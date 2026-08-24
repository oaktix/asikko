"use client";

import Link from "next/link";
import BrandLogo from "@/components/layout/BrandLogo";
import { SOCIAL_LINKS } from "@/lib/social";

interface FooterProps {
  theme?: "light" | "dark";
}

export default function Footer({ theme = "light" }: FooterProps) {
  return (
    <footer
      className="border-t py-16 transition-all duration-300 border-black/[0.06] dark:border-white/[0.08] bg-[#F5F0E8] dark:bg-[#0D0D0D] text-zinc-900 dark:text-white"
    >
      <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-6 gap-10">
        <div className="md:col-span-2 space-y-6">
          <Link href="/" className="flex items-center gap-2 group">
            <BrandLogo className="h-10 w-auto object-contain" />
          </Link>
          <p className="text-xs leading-relaxed max-w-sm text-zinc-500 dark:text-zinc-400 font-medium">
            ASIKKO is where organizers discover their next venue, professionals find their next gig,
            and audiences find their next unforgettable night.
          </p>
          <div className="text-xs font-semibold text-zinc-400 dark:text-zinc-500">
            Support:{" "}
            <a href="mailto:hello@asikko.com" className="text-[#FF3D1F] hover:underline font-bold">
              hello@asikko.com
            </a>
          </div>
        </div>

        <div>
          <h4 className="text-[11px] font-bold uppercase tracking-widest mb-4 text-zinc-800 dark:text-zinc-300">
            Discover
          </h4>
          <ul className="space-y-2.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            <li>
              <Link href="/events" className="hover:text-[#FF3D1F] transition-colors">
                Browse events
              </Link>
            </li>
            <li>
              <Link href="/categories" className="hover:text-[#FF3D1F] transition-colors">
                Categories
              </Link>
            </li>
            <li>
              <Link href="/vendors" className="hover:text-[#FF3D1F] transition-colors">
                Organisers
              </Link>
            </li>
            <li>
              <Link href="/events?featured=1" className="hover:text-[#FF3D1F] transition-colors">
                Featured
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-[11px] font-bold uppercase tracking-widest mb-4 text-zinc-800 dark:text-zinc-300">
            Sell
          </h4>
          <ul className="space-y-2.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            <li>
              <Link href="/signup" className="hover:text-[#FF3D1F] transition-colors">
                List your event
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-[#FF3D1F] transition-colors">
                Organiser login
              </Link>
            </li>
            <li>
              <Link href="/scan" className="hover:text-[#FF3D1F] transition-colors">
                Staff scanner
              </Link>
            </li>
            <li>
              <Link href="/pricing" className="hover:text-[#FF3D1F] transition-colors">
                Pricing
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-[11px] font-bold uppercase tracking-widest mb-4 text-zinc-800 dark:text-zinc-300">
            Features
          </h4>
          <ul className="space-y-2.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            <li>
              <Link href="/flexpay" className="hover:text-[#FF3D1F] transition-colors">
                FlexPay
              </Link>
            </li>
            <li>
              <Link href="/features/flexpay-chip-in" className="hover:text-[#FF3D1F] transition-colors">
                FlexPay Chip-In
              </Link>
            </li>
            <li>
              <Link href="/features/group-orders" className="hover:text-[#FF3D1F] transition-colors">
                Group Orders
              </Link>
            </li>
            <li>
              <Link href="/features/ticket-transfers" className="hover:text-[#FF3D1F] transition-colors">
                Ticket Transfers
              </Link>
            </li>
            <li>
              <Link href="/tickets/recover" className="hover:text-[#FF3D1F] transition-colors">
                Recover Tickets
              </Link>
            </li>
            <li>
              <Link href="/amplify" className="hover:text-[#FF3D1F] transition-colors">
                Amplify
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-[11px] font-bold uppercase tracking-widest mb-4 text-zinc-800 dark:text-zinc-300">
            Company
          </h4>
          <ul className="space-y-2.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            <li>
              <Link href="/about" className="hover:text-[#FF3D1F] transition-colors">
                About ASIKKO
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-[#FF3D1F] transition-colors">
                Contact
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-[#FF3D1F] transition-colors">
                Terms
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-[#FF3D1F] transition-colors">
                Privacy
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 pt-10 mt-10 border-t flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-semibold uppercase tracking-wider border-black/[0.06] dark:border-white/[0.08] text-zinc-400">
        <p>© 2026 ASIKKO. All rights reserved.</p>
        <div className="flex gap-5">
          <a href={SOCIAL_LINKS.instagram} target="_blank" rel="noopener noreferrer" className="hover:text-[#FF3D1F] transition-colors">Instagram</a>
          <a href={SOCIAL_LINKS.x} target="_blank" rel="noopener noreferrer" className="hover:text-[#FF3D1F] transition-colors">X</a>
          <a href={SOCIAL_LINKS.tiktok} target="_blank" rel="noopener noreferrer" className="hover:text-[#FF3D1F] transition-colors">TikTok</a>
        </div>
      </div>
    </footer>
  );
}
