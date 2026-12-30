import { BadgeCheck, Copy, Download, Globe, Lock, Puzzle, ServerOff, Smartphone, Upload, UserCheck, Link2 } from "lucide-react";
import FeaturePage, { featureMetadata } from "../FeaturePage";

export const metadata = featureMetadata(
  "WordPress Plugin for Asikko Tickets | ASIKKO",
  "Download the Asikko Tickets WordPress plugin, set it up in minutes, and sell tickets on your WordPress site with a shortcode.",
);

const DOWNLOAD_HREF = "/downloads/asikko-tickets.zip";

export default function Page() {
  return (
    <FeaturePage
      content={{
        name: "WordPress Plugin",
        icon: Puzzle,
        headline: "Sell tickets on WordPress.",
        highlight: "With one shortcode.",
        intro: "Install the Asikko Tickets plugin, paste the code from your dashboard, and add the shortcode to any page in Elementor or your page builder.",
        badge: "Free download",
        cta: { href: "#download", label: "Download the plugin" },
        steps: [
          { icon: Download, title: "Download the plugin", desc: "Get the asikko-tickets.zip file from the download section below." },
          { icon: Upload, title: "Install it in WordPress", desc: "Go to Plugins, then Add New Plugin, then Upload Plugin. Choose the zip, click Install Now, and activate it." },
          { icon: Copy, title: "Copy the code from Asikko", desc: "In your organizer dashboard, open the event's Embed page, add your website, and copy the code." },
          { icon: Globe, title: "Paste it in Settings", desc: "Open Settings, then Asikko Tickets. Paste the code, save, and copy the shortcode it gives you." },
          { icon: Puzzle, title: "Add the shortcode to a page", desc: "In Elementor, drop a Shortcode widget on the page and paste the shortcode. In the block editor, use the Shortcode block." },
        ],
        benefitsTitle: "What you get",
        benefits: [
          { icon: ServerOff, title: "No code to edit.", desc: "No theme files and no HTML. The plugin handles the script and the markup." },
          { icon: Link2, title: "Always a way to buy.", desc: "If the form can't load, visitors still see a link to your event on Asikko." },
          { icon: Globe, title: "Several events, one site.", desc: "Add as many events as you like. Each gets its own shortcode." },
          { icon: Lock, title: "Payments stay with Asikko.", desc: "Your WordPress site never handles card details." },
          { icon: BadgeCheck, title: "Check in as usual.", desc: "Tickets are issued and scanned the same way as every other Asikko ticket." },
          { icon: Smartphone, title: "Fits any screen.", desc: "The form sizes itself to your page, on phones too." },
        ],
        faqs: [
          { q: "What do I need?", a: "WordPress 6.0 or newer, PHP 7.4 or newer, and an Asikko event with the website embed turned on. You need an organizer account to get the code." },
          { q: "Why do I only see a link instead of the form?", a: "The address of your site probably isn't listed for the event. Check the Embed page on Asikko. www and non-www are different addresses, and so are http and https, so list every version your visitors use. Changes take about a minute." },
          { q: "Which page builders does it work with?", a: "Any builder that runs WordPress shortcodes. That includes Elementor's Shortcode widget and the block editor's Shortcode block. Use a shortcode widget, not an HTML widget, because HTML widgets usually don't run shortcodes. We haven't tested every builder." },
          { q: "Can I sell tickets for more than one event on the same site?", a: "Yes. Add each event in the plugin and use its shortcode on the page where it should appear." },
          { q: "How do I stop selling tickets on my site?", a: "Turn the website off on the event's Embed page in Asikko. The fallback link stays on your page, but the form stops appearing." },
          { q: "What happens if I remove an event from the plugin's list?", a: "Only the saved label is removed. Pages that already use the shortcode keep working. To stop the form, turn the website off in Asikko." },
          { q: "What happens if I deactivate or delete the plugin?", a: "WordPress will show the shortcodes as plain text. Remove them from your pages first, then deactivate or delete the plugin." },
          { q: "My site has a Content Security Policy. What do I add?", a: "Allow https://asikko.com in script-src and frame-src." },
          { q: "How do I update the plugin?", a: "Download the new zip from this page and upload it on the Add New Plugin screen. WordPress will ask whether to replace the current version. Your saved events are kept." },
          { q: "Do guests need an Asikko account?", a: "No. The ticket goes to the email address they enter." },
        ],
        closing: "Install it once, paste your code, and your WordPress site sells tickets.",
      }}
    >
      <section id="download" className="scroll-mt-28">
        <div className="mx-auto max-w-2xl rounded-3xl border border-[#FF3D1F] bg-white p-8 text-center dark:border-white/10 dark:bg-zinc-900 md:p-10">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#FF3D1F]/10 text-[#FF3D1F]">
            <Puzzle className="h-7 w-7" aria-hidden />
          </div>
          <h2 className="mt-5 font-heading text-2xl font-extrabold">Asikko Tickets for WordPress</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Version 1.0.0. Requires WordPress 6.0+ and PHP 7.4+. Free for Asikko organizers.
          </p>
          <a
            href={DOWNLOAD_HREF}
            download
            className="press mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#FF3D1F] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF3D1F]/20"
          >
            <Download className="h-4 w-4" aria-hidden /> Download asikko-tickets.zip
          </a>
          <p className="mt-4 text-xs text-zinc-500">
            Don&apos;t have an event on Asikko yet?{" "}
            <a href="/organizer/events" className="font-bold text-zinc-700 underline dark:text-zinc-300">
              Start here
            </a>
            .
          </p>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#FF3D1F] bg-white p-6 dark:border-white/10 dark:bg-zinc-900">
          <div className="flex items-start gap-3">
            <UserCheck className="mt-0.5 h-5 w-5 flex-none text-[#FF3D1F]" aria-hidden />
            <div>
              <h3 className="font-heading text-base font-extrabold">Before you start</h3>
              <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Your website&apos;s address has to be listed for the event on Asikko. Use the exact address your visitors type, with or without www.
              </p>
            </div>
          </div>
        </div>
      </section>
    </FeaturePage>
  );
}
