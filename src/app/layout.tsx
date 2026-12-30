import type { Metadata, Viewport } from "next";
import { Syne, DM_Sans, Space_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { SOCIAL_HANDLE } from "@/lib/social";

const dmSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const syne = Syne({
  variable: "--font-heading",
  subsets: ["latin"],
});

const spaceMono = Space_Mono({
  variable: "--font-mono",
  weight: ["400", "700"],
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F0E8" },
    { media: "(prefers-color-scheme: dark)", color: "#0D0D0D" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://asikko.com"),
  applicationName: "ASIKKO",
  appleWebApp: {
    capable: true,
    title: "ASIKKO",
    statusBarStyle: "black-translucent",
  },
  title: "ASIKKO — The ticketing OS for Africa",
  description: "Sell tickets for events, transport routes and more. Checkout, QR passes, check-in and websites, all on one platform.",
  keywords: ["ticketing", "event tickets", "bus tickets", "transport tickets", "QR tickets", "Nigeria", "Africa", "check-in"],
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.png", type: "image/png" },
    ],
    shortcut: "/favicon.svg",
    apple: "/favicon.png",
  },
  openGraph: {
    title: "ASIKKO — The ticketing OS for Africa",
    description: "Sell tickets for events, transport routes and more. Checkout, QR passes, check-in and websites, all on one platform.",
    url: "https://asikko.com",
    siteName: "ASIKKO",
    images: [
      {
        url: "/logo-header.png",
        width: 1200,
        height: 630,
        alt: "ASIKKO Logo",
      },
    ],
    locale: "en_NG",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ASIKKO — The ticketing OS for Africa",
    description: "Sell tickets for events, transport routes and more. Checkout, QR passes, check-in and websites, all on one platform.",
    images: ["/logo-header.png"],
    site: SOCIAL_HANDLE,
    creator: SOCIAL_HANDLE,
  },
};

import { ThemeProvider } from "@/components/ThemeProvider";
import { Toaster } from "sonner";
import ScrollReveals from "@/components/ui/ScrollReveals";
import PublicTabBar from "@/components/layout/PublicTabBar";
import MobileProvider from "@/components/mobile/MobileProvider";
import ServiceWorkerRegister from "@/components/mobile/ServiceWorkerRegister";
import InstallPrompt from "@/components/mobile/InstallPrompt";
import SyncStatusBadge from "@/components/mobile/SyncStatusBadge";
import UpdatePrompt from "@/components/mobile/UpdatePrompt";

import { SmoothScrollProvider } from "@/components/providers/SmoothScrollProvider";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${syne.variable} ${spaceMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <SmoothScrollProvider>
            <MobileProvider>
              <ServiceWorkerRegister />
              <ScrollReveals />
              {children}
              <div data-app-chrome>
                <PublicTabBar />
                <InstallPrompt />
                <SyncStatusBadge />
                <UpdatePrompt />
              </div>
            </MobileProvider>
          </SmoothScrollProvider>
          <Toaster
            position="top-center"
            offset={16}
            gap={8}
            toastOptions={{
              style: {
                borderRadius: "14px",
                border: "1px solid var(--color-zinc-200, #FF3D1F)",
                fontFamily: "var(--font-sans), sans-serif",
              },
              className: "asikko-toast",
            }}
          />
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}

