"use client";

import Image from "next/image";
import { TEMPLATES, type TemplateKey } from "@/lib/sites/content";

/** Event creation: optionally start a website from a template. */
export default function WebsiteStep({
  value,
  onChange,
  price,
}: {
  value: TemplateKey | null;
  onChange: (key: TemplateKey | null) => void;
  price: number;
}) {
  const box = (on: boolean) =>
    `block cursor-pointer overflow-hidden rounded-xl border-2 focus-within:ring-2 focus-within:ring-flame-500 ${on ? "border-flame-600 dark:border-flame-500" : "border-zinc-200 dark:border-white/10"}`;
  return (
    <fieldset className="space-y-4">
      <legend className="sr-only">Website design</legend>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Building and previewing is free. You pay ₦{price.toLocaleString()} only if you publish it, and you can add one later from Websites &amp; Embeds.
      </p>
      <label className={`${box(value === null)} p-4 text-sm font-bold text-zinc-900 dark:text-white`}>
        <input type="radio" name="website-template" className="sr-only" checked={value === null} onChange={() => onChange(null)} />
        No website for now
        <span className="block font-normal text-zinc-500 dark:text-zinc-400">Your event still gets its own page on Asikko.</span>
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {TEMPLATES.map((t) => (
          <div key={t.key}>
            <label className={box(value === t.key)}>
              <input type="radio" name="website-template" className="sr-only" checked={value === t.key} onChange={() => onChange(t.key)} />
              <Image src={`/templates/shots/${t.key}.webp`} alt="" width={1280} height={800} sizes="(min-width: 640px) 320px, 100vw" className="h-auto w-full" />
              <span className="block p-3 text-sm font-bold text-zinc-900 dark:text-white">{t.name}{value === t.key && " (selected)"}</span>
            </label>
            <a href={`/templates/${t.key}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center text-sm font-semibold text-zinc-600 underline dark:text-zinc-300">
              Preview {t.name}
            </a>
          </div>
        ))}
      </div>
      {value === "transport" && (
        <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          After this, add your trips under Departures. Route websites are paid for by the year, and you&apos;ll see that price before you pay.
        </p>
      )}
    </fieldset>
  );
}
