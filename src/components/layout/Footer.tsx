"use client";

import Link from "next/link";
import BrandLogo from "@/components/layout/BrandLogo";
import { SOCIAL_LINKS } from "@/lib/social";

interface FooterProps {
  theme?: "light" | "dark";
}

export default function Footer({ theme = "light" }: FooterProps) {
  const isDark = theme === "dark";

  return (
    <footer
      className="border-t py-16 transition-all duration-300 border-[#E0DAD0] dark:border-zinc-800/80 bg-white dark:bg-[#0D0D0D] text-zinc-900 dark:text-white"
    >
      <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-5 gap-10">
        <div className="md:col-span-2 space-y-6">
          <Link href="/" className="flex items-center gap-2 group">
            <BrandLogo className="h-16 w-auto object-contain" />
          </Link>
          <p className="text-xs leading-relaxed max-w-sm text-zinc-500 dark:text-zinc-400">
            Hi, I&apos;m KKo 🐼 — your front-row pass to Africa&apos;s most unforgettable events.
            Concerts, festivals, conferences and more: find your moment, grab your tickets in
            seconds, and breeze in with just a QR code. Let&apos;s make some memories.
          </p>
          <div className="text-xs font-bold text-zinc-400 dark:text-zinc-500">
            Support:{" "}
            <a href="mailto:hello@asikko.com" className="text-indigo-500 hover:underline">
              hello@asikko.com
            </a>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-widest mb-4 text-zinc-800 dark:text-zinc-300">
            Discover
          </h4>
          <ul className="space-y-2.5 text-xs font-bold text-zinc-500 dark:text-zinc-400">
            <li>
              <Link href="/events" className="hover:text-indigo-500 transition-colors">
                Browse events
              </Link>
            </li>
            <li>
              <Link href="/categories" className="hover:text-indigo-500 transition-colors">
                Categories
              </Link>
            </li>
            <li>
              <Link href="/vendors" className="hover:text-indigo-500 transition-colors">
                Organisers
              </Link>
            </li>
            <li>
              <Link href="/events?featured=1" className="hover:text-indigo-500 transition-colors">
                Featured
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-widest mb-4 text-zinc-800 dark:text-zinc-300">
            Sell
          </h4>
          <ul className="space-y-2.5 text-xs font-bold text-zinc-500 dark:text-zinc-400">
            <li>
              <Link href="/signup" className="hover:text-indigo-500 transition-colors">
                List your event
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-indigo-500 transition-colors">
                Organiser login
              </Link>
            </li>
            <li>
              <Link href="/scan" className="hover:text-indigo-500 transition-colors">
                Staff scanner
              </Link>
            </li>
            <li>
              <Link href="/pricing" className="hover:text-indigo-500 transition-colors">
                Pricing
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-widest mb-4 text-zinc-800 dark:text-zinc-300">
            Company
          </h4>
          <ul className="space-y-2.5 text-xs font-bold text-zinc-500 dark:text-zinc-400">
            <li>
              <Link href="/about" className="hover:text-indigo-500 transition-colors">
                About ASIKKO
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-indigo-500 transition-colors">
                Contact
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-indigo-500 transition-colors">
                Terms
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-indigo-500 transition-colors">
                Privacy
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 pt-12 mt-12 border-t flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-bold uppercase tracking-wider border-[#E0DAD0] dark:border-zinc-800/80 text-zinc-500">
        <p>© 2026 ASIKKO. All rights reserved.</p>
        <div className="flex gap-4">
          <a href={SOCIAL_LINKS.instagram} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-500 transition-colors">Instagram</a>
          <a href={SOCIAL_LINKS.x} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-500 transition-colors">X</a>
          <a href={SOCIAL_LINKS.tiktok} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-500 transition-colors">TikTok</a>
        </div>
      </div>
    </footer>
  );
}
