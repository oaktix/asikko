"use client";

import Link from "next/link";
import BrandLogo from "@/components/layout/BrandLogo";
import { usePathname } from "next/navigation";
import {
  HiSquares2X2,
  HiTicket,
  HiCalendarDays,
  HiHeart,
  HiCog6Tooth,
  HiArrowRightOnRectangle,
  HiPlusCircle,
  HiUsers,
  HiChartBar,
  HiWallet,
  HiShieldCheck,
  HiEnvelope,
  HiBanknotes,
  HiTag,
  HiBriefcase,
  HiChatBubbleLeftRight,
  HiPhoto,
  HiGlobeAlt,
  HiCreditCard,
  HiMegaphone,
  HiRocketLaunch,
  HiReceiptPercent,
  HiMagnifyingGlass,
} from "react-icons/hi2";
import { createClient } from "@/lib/supabase/client";
import { clearAllLocalData } from "@/lib/mobile/security/wipe";

interface SidebarProps {
  role: 'user' | 'vendor' | 'admin' | 'super_admin' | 'staff' | 'professional';
}

type NavItem =
  | { name: string; href: string; icon: React.ElementType }
  | { separator: true; label: string };

export function Sidebar({ role }: SidebarProps) {
  const pathname = usePathname();
  const supabase = createClient();

  const handleSignOut = () => {
    void supabase.auth.signOut().catch(() => {});
    void clearAllLocalData().finally(() => {
      window.location.href = "/auth/signout";
    });
  };

  const navItems: Record<string, NavItem[]> = {
    user: [
      { name: "Overview", href: "/dashboard", icon: HiSquares2X2 },
      { name: "My Tickets", href: "/dashboard/tickets", icon: HiTicket },
      { name: "Orders", href: "/dashboard/orders", icon: HiReceiptPercent },
      { name: "FlexPay", href: "/dashboard/flexpay", icon: HiCreditCard },
      { name: "Amplify", href: "/dashboard/amplify", icon: HiRocketLaunch },
      { name: "Saved Events", href: "/dashboard/saved", icon: HiHeart },
      { name: "Settings", href: "/dashboard/settings", icon: HiCog6Tooth },
      { separator: true, label: "Pro" },
      { name: "Professional Hub", href: "/professional", icon: HiBriefcase },
    ],
    vendor: [
      { name: "Overview", href: "/organizer", icon: HiSquares2X2 },
      { name: "My Events", href: "/organizer/events", icon: HiCalendarDays },
      { name: "Scan Tickets", href: "/scan", icon: HiTicket },
      { name: "Attendees", href: "/organizer/attendees", icon: HiUsers },
      { name: "Team Access", href: "/organizer/team", icon: HiUsers },
      { name: "Analytics", href: "/organizer/analytics", icon: HiChartBar },
      { name: "Communications", href: "/organizer/communications", icon: HiEnvelope },
      { name: "Updates", href: "/organizer/updates", icon: HiMegaphone },
      { name: "Coupons", href: "/organizer/coupons", icon: HiTag },
      { name: "FlexPay", href: "/organizer/flexpay", icon: HiCreditCard },
      { name: "Amplify", href: "/organizer/amplify", icon: HiRocketLaunch },
      { name: "Financials", href: "/organizer/finances", icon: HiWallet },
      { name: "Settings", href: "/organizer/settings", icon: HiCog6Tooth },
      { separator: true, label: "Pro" },
      { name: "Professional Hub", href: "/professional", icon: HiBriefcase },
    ],
    professional: [
      { name: "Back to ASIKKO", href: "/dashboard", icon: HiSquares2X2 },
      { separator: true, label: "Professional" },
      { name: "My Profile", href: "/professional", icon: HiBriefcase },
      { name: "Portfolio", href: "/professional/portfolio", icon: HiPhoto },
      { name: "Inquiries", href: "/professional/inquiries", icon: HiChatBubbleLeftRight },
      { name: "Settings", href: "/professional/settings", icon: HiCog6Tooth },
    ],
    admin: [
      { name: "Platform Health", href: "/admin", icon: HiSquares2X2 },
      { name: "Vendors", href: "/admin/vendors", icon: HiShieldCheck },
      { name: "Events", href: "/admin/events", icon: HiCalendarDays },
      { name: "Professionals", href: "/admin/professionals", icon: HiBriefcase },
      { name: "Transactions", href: "/admin/transactions", icon: HiWallet },
      { name: "Order Lookup", href: "/admin/orders", icon: HiMagnifyingGlass },
      { name: "FlexPay", href: "/admin/flexpay", icon: HiCreditCard },
      { name: "Amplify", href: "/admin/amplify", icon: HiRocketLaunch },
      { name: "Withdrawals", href: "/admin/withdrawals", icon: HiBanknotes },
      { name: "KYC Verification", href: "/admin/kyc", icon: HiShieldCheck },
      { name: "Email Campaigns", href: "/admin/email-campaigns", icon: HiEnvelope },
      { name: "Broadcast", href: "/admin/broadcast", icon: HiMegaphone },
      { name: "Coupons", href: "/admin/coupons", icon: HiTag },
      { name: "System", href: "/admin/system", icon: HiCog6Tooth },
      { separator: true, label: "Pro" },
      { name: "Professional Hub", href: "/professional", icon: HiBriefcase },
    ],
    super_admin: [
      { name: "Platform Health", href: "/admin", icon: HiSquares2X2 },
      { name: "Users", href: "/admin/users", icon: HiUsers },
      { name: "Vendors", href: "/admin/vendors", icon: HiShieldCheck },
      { name: "Events", href: "/admin/events", icon: HiCalendarDays },
      { name: "Professionals", href: "/admin/professionals", icon: HiBriefcase },
      { name: "Transactions", href: "/admin/transactions", icon: HiWallet },
      { name: "Order Lookup", href: "/admin/orders", icon: HiMagnifyingGlass },
      { name: "FlexPay", href: "/admin/flexpay", icon: HiCreditCard },
      { name: "Amplify", href: "/admin/amplify", icon: HiRocketLaunch },
      { name: "Withdrawals", href: "/admin/withdrawals", icon: HiBanknotes },
      { name: "KYC Verification", href: "/admin/kyc", icon: HiShieldCheck },
      { name: "Email Campaigns", href: "/admin/email-campaigns", icon: HiEnvelope },
      { name: "Broadcast", href: "/admin/broadcast", icon: HiMegaphone },
      { name: "Coupons", href: "/admin/coupons", icon: HiTag },
      { name: "System", href: "/admin/system", icon: HiCog6Tooth },
      { separator: true, label: "Pro" },
      { name: "Professional Hub", href: "/professional", icon: HiBriefcase },
    ],
    staff: [
      { name: "Scan Tickets", href: "/scan", icon: HiTicket },
    ],
  };

  const items = navItems[role] || navItems.user;

  return (
    <div className="w-full lg:w-64 h-full flex flex-col p-6 bg-[#F5F0E8] dark:bg-[#1A1A1A] border-r border-black/[0.06] dark:border-white/[0.08] relative">
      <Link href="/" className="flex items-center mb-8 px-2" aria-label="Back to main website">
        <BrandLogo className="h-7 w-auto object-contain" />
      </Link>

      <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1">
        {items.map((item, i) => {
          if ("separator" in item) {
            return (
              <div key={`sep-${i}`} className="pt-4 pb-1 px-3">
                <p className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest">{item.label}</p>
              </div>
            );
          }
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl transition-all duration-200 group text-sm font-semibold ${
                isActive
                  ? "bg-[#FF3D1F]/10 text-[#FF3D1F] shadow-xs font-bold"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-[#FF3D1F] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
              }`}
            >
              <item.icon className={`w-5 h-5 ${isActive ? "text-[#FF3D1F]" : "text-zinc-400 group-hover:text-[#FF3D1F]"}`} />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {role === 'vendor' && (
        <Link 
          href="/organizer/events/new"
          className="mb-4 mt-2 flex items-center justify-center gap-2 w-full py-3 rounded-full bg-[#FF3D1F] text-white font-semibold hover:bg-[#FF3D1F]/90 transition-all shadow-md shadow-[#FF3D1F]/20 text-sm"
        >
          <HiPlusCircle className="w-5 h-5" />
          Create Event
        </Link>
      )}

      <div className="mt-auto border-t border-black/[0.06] dark:border-white/[0.08] pt-4 space-y-1">
        <Link
          href="/"
          className="flex items-center gap-3 px-3.5 py-2.5 w-full rounded-2xl text-zinc-500 hover:text-[#FF3D1F] hover:bg-black/5 dark:hover:bg-white/5 transition-all text-sm font-medium"
        >
          <HiGlobeAlt className="w-5 h-5 text-zinc-400" />
          <span>Main website</span>
        </Link>
        <button
          onClick={handleSignOut}
          className="flex items-center gap-3 px-3.5 py-2.5 w-full rounded-2xl text-zinc-500 hover:text-[#FF3D1F] hover:bg-[#FF3D1F]/10 transition-all text-sm font-medium cursor-pointer"
        >
          <HiArrowRightOnRectangle className="w-5 h-5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
