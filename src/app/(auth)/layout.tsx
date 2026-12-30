import type { Metadata } from "next";

/** Sign-in, sign-up and verification pages are for people, not search engines. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
