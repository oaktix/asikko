import { Mail, Phone, MapPin, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { SOCIAL_LINKS, SOCIAL_HANDLE } from "@/lib/social";
import type { Metadata } from 'next';

export const generateMetadata = async (): Promise<Metadata> => ({
  title: "Contact ASIKKO",
  description: "Get in touch with ASIKKO support and sales.",
  openGraph: {
    title: "Contact ASIKKO",
    description: "Get in touch with ASIKKO support and sales.",
    images: [{ url: "/logo-header.png", width: 1200, height: 630, alt: "ASIKKO" }],
    type: "website",
    url: process.env.NEXT_PUBLIC_SITE_URL
  },
  twitter: {
    card: "summary_large_image",
    title: "Contact ASIKKO",
    description: "Get in touch with ASIKKO support and sales.",
    images: ["/logo-header.png"],
    site: SOCIAL_HANDLE,
    creator: SOCIAL_HANDLE
  }
});

export default async function ContactPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div className="flex flex-col min-h-screen bg-[#FFFFFF] dark:bg-[#0D0D0D] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Header */}
      <Navbar user={user} theme="light" />

      {/* Content */}
      <main className="flex-1 max-w-5xl mx-auto w-full pt-32 pb-24 px-6 relative">
        <div data-reveal className="text-center mb-16 animate-fade-up">
          <h1 className="text-4xl md:text-5xl font-bold font-heading text-indigo-500 tracking-tight">Get in touch</h1>
          <p className="text-zinc-500 text-sm mt-2 leading-relaxed">Have questions? We are here to help.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-12 items-start">
          {/* Details */}
          <div data-reveal className="md:col-span-2 space-y-8">
            <h3 className="text-xs uppercase font-bold text-zinc-400 tracking-widest">Contact Information</h3>
            
            <div className="space-y-6">
              <div className="flex gap-4 items-start">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-500 shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-zinc-800 dark:text-zinc-100">Email Address</h4>
                  <a href="mailto:hello@asikko.com" className="text-indigo-500 text-sm font-bold hover:underline">hello@asikko.com</a>
                </div>
              </div>

              <div className="flex gap-4 items-start">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-500 shrink-0">
                  <Phone className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-zinc-800 dark:text-zinc-100">Phone Support</h4>
                  <a href="tel:+2348129411912" className="text-indigo-500 text-sm font-bold hover:underline">0812 941 1912</a>
                </div>
              </div>

              <div className="flex gap-4 items-start">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-500 shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-zinc-800 dark:text-zinc-100">Office Location</h4>
                  <p className="text-zinc-500 text-sm font-bold">Ibadan, Nigeria</p>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-[#80B0EC] dark:border-white/10 space-y-3">
              <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Official Channels</h4>
              <div className="flex flex-wrap gap-4 text-xs font-bold text-zinc-500">
                <a href={SOCIAL_LINKS.instagram} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-500 transition-colors">Instagram (@asikkotickets)</a>
                <a href={SOCIAL_LINKS.x} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-500 transition-colors">X (@asikkotickets)</a>
                <a href={SOCIAL_LINKS.tiktok} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-500 transition-colors">TikTok (@asikkotickets)</a>
              </div>
            </div>
          </div>

          {/* Form */}
          <div data-reveal className="md:col-span-3 glass-card p-8 bg-white dark:bg-zinc-900 border-[#80B0EC] dark:border-white/10">
            <form className="space-y-5">
              <div>
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Full name</label>
                <input 
                  type="text" 
                  placeholder="Enter your name" 
                  className="w-full mt-1.5 bg-white dark:bg-zinc-950 border border-[#80B0EC] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-indigo-500 transition-colors text-sm placeholder:text-zinc-400 text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Email address</label>
                <input 
                  type="email" 
                  placeholder="you@example.com" 
                  className="w-full mt-1.5 bg-white dark:bg-zinc-950 border border-[#80B0EC] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-indigo-500 transition-colors text-sm placeholder:text-zinc-400 text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Subject</label>
                <input 
                  type="text" 
                  placeholder="How can we help?" 
                  className="w-full mt-1.5 bg-white dark:bg-zinc-950 border border-[#80B0EC] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-indigo-500 transition-colors text-sm placeholder:text-zinc-400 text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-400 uppercase tracking-wide">Message</label>
                <textarea 
                  rows={5} 
                  placeholder="Write your message details..." 
                  className="w-full mt-1.5 bg-white dark:bg-zinc-950 border border-[#80B0EC] dark:border-white/10 rounded-xl px-4 py-3 focus:outline-none focus:border-indigo-500 transition-colors text-sm placeholder:text-zinc-400 text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <button 
                type="button" 
                className="press w-full py-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/10 cursor-pointer"
              >
                <Send className="w-4 h-4" /> Send Message
              </button>
            </form>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer theme="light" />
    </div>
  );
}
