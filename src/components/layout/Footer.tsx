"use client";

import Link from "next/link";
import { SOCIAL_LINKS } from "@/lib/social";

interface FooterProps {
  theme?: "light" | "dark" | string;
}

export default function Footer({ theme = "dark" }: FooterProps = {}) {
  return (
    <footer className="w-full bg-black text-[#8D969E] pt-20 pb-16 px-6 md:px-12 border-t border-white/[0.08]">
      <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-6 gap-10 md:gap-8 pb-16">
        {/* Brand Column */}
        <div className="col-span-2 space-y-4">
          <Link href="/" className="inline-block">
            <span className="font-heading font-extrabold text-2xl tracking-tight text-white">
              ASI<span className="text-[#FF3D1F]">KK</span>O
            </span>
          </Link>
          <p className="text-sm text-[#8D969E] max-w-sm leading-relaxed">
            The ticketing OS for Africa. Sell and buy tickets for events and transport routes, reserve with flexible payments, and board with a cryptographic digital pass.
          </p>
          <div className="pt-2 text-xs font-semibold text-zinc-500">
            Direct Support:{" "}
            <a href="mailto:hello@asikko.com" className="text-white hover:text-[#FF3D1F] transition-colors underline">
              hello@asikko.com
            </a>
          </div>
        </div>

        {/* Discover */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
            Discover
          </h4>
          <ul className="space-y-3 text-sm font-medium">
            <li>
              <Link href="/events" className="hover:text-white transition-colors">
                Browse Events
              </Link>
            </li>
            <li>
              <Link href="/categories" className="hover:text-white transition-colors">
                Categories
              </Link>
            </li>
            <li>
              <Link href="/vendors" className="hover:text-white transition-colors">
                Organizers
              </Link>
            </li>
            <li>
              <Link href="/events?featured=1" className="hover:text-white transition-colors">
                Featured Drops
              </Link>
            </li>
          </ul>
        </div>

        {/* For Organizers */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
            Organizers
          </h4>
          <ul className="space-y-3 text-sm font-medium">
            <li>
              <Link href="/signup" className="hover:text-white transition-colors">
                List Your Event
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-white transition-colors">
                Organizer Login
              </Link>
            </li>
            <li>
              <Link href="/scan" className="hover:text-white transition-colors">
                Gate Scanner Tool
              </Link>
            </li>
            <li>
              <Link href="/pricing" className="hover:text-white transition-colors">
                Pricing & Fees
              </Link>
            </li>
          </ul>
        </div>

        {/* Features & Innovation */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
            Innovation
          </h4>
          <ul className="space-y-3 text-sm font-medium">
            <li>
              <Link href="/flexpay" className="hover:text-white transition-colors">
                FlexPay Installments
              </Link>
            </li>
            <li>
              <Link href="/amplify" className="hover:text-white transition-colors">
                Amplify Affiliates
              </Link>
            </li>
            <li>
              <Link href="/features/group-orders" className="hover:text-white transition-colors">
                Group Orders
              </Link>
            </li>
            <li>
              <Link href="/features/ticket-transfers" className="hover:text-white transition-colors">
                Ticket Transfers
              </Link>
            </li>
            {[
              ["/features/transport-routes", "Transport Websites"],
              ["/features/sponsored-tickets", "Sponsored Tickets"],
              ["/features/event-websites", "Event Websites"],
              ["/features/website-embed", "Website Embed"],
              ["/features/ai-flyer", "AI Flyer Import"],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="hover:text-white transition-colors">
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/professionals" className="hover:text-white transition-colors">
                Event Pros Hub
              </Link>
            </li>
          </ul>
        </div>

        {/* Company & Legal */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
            Company
          </h4>
          <ul className="space-y-3 text-sm font-medium">
            <li>
              <Link href="/about" className="hover:text-white transition-colors">
                About Asikko
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-white transition-colors">
                Contact & Press
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-white transition-colors">
                Terms of Service
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-white transition-colors">
                Privacy Policy
              </Link>
            </li>
          </ul>
        </div>
      </div>

      {/* Bottom Bar — Hairline Divider + Copyright & Socials */}
      <div className="max-w-6xl mx-auto pt-8 border-t border-white/[0.08] flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-medium text-zinc-500">
        <p>© 2026 ASIKKO. All rights reserved. The ticketing OS for Africa.</p>
        <div className="flex items-center gap-6">
          <a
            href={SOCIAL_LINKS.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white transition-colors"
          >
            Instagram
          </a>
          <a
            href={SOCIAL_LINKS.x}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white transition-colors"
          >
            X (Twitter)
          </a>
          <a
            href={SOCIAL_LINKS.tiktok}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white transition-colors"
          >
            TikTok
          </a>
        </div>
      </div>
    </footer>
  );
}
