"use client";

import { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import TicketForm, { type TicketFormProps } from "@/components/checkout/TicketForm";
import { TEMPLATES, type SiteContent, type TemplateKey } from "@/lib/sites/content";
import type { SiteEventInfo } from "@/lib/sites/info";
import SiteRenderer from "./SiteRenderer";
import ThemeControls, { Choice } from "./ThemeControls";

export default function TemplatePreview(p: { current: TemplateKey; content: SiteContent; info: SiteEventInfo; form: TicketFormProps }) {
  const [theme, setTheme] = useState(p.content.theme);
  const [width, setWidth] = useState<"desktop" | "phone">("desktop");
  const [open, setOpen] = useState(false);
  return (
    <div className="flex h-dvh flex-col bg-black">
      <div className="z-10 border-b border-white/15 px-4 py-2 text-white">
        <div className="flex items-center gap-2">
          <Link href="/templates" className="hidden min-h-11 items-center pr-2 text-sm font-semibold text-zinc-300 hover:text-white sm:flex">All templates</Link>
          <select
            aria-label="Template"
            value={p.current}
            onChange={(e) => window.location.assign(`/templates/${e.target.value}`)}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-black px-3 text-sm font-bold sm:flex-none"
          >
            {TEMPLATES.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
          </select>
          <button type="button" aria-expanded={open} aria-label="Colours and fonts" onClick={() => setOpen(!open)} className="grid h-11 w-11 place-items-center rounded-lg border border-white/15 xl:hidden">
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <Link href={`/organizer/websites?template=${p.current}`} className="ml-auto flex min-h-11 shrink-0 items-center rounded-lg bg-[#FF3D1F] px-5 text-sm font-bold">Use this</Link>
        </div>
        <div className={`${open ? "flex" : "hidden"} flex-wrap items-end gap-x-6 gap-y-3 pb-2 pt-3 xl:flex`}>
          <ThemeControls theme={theme} onChange={setTheme} />
          <div className="hidden md:block">
            <Choice label="Screen" value={width} options={[["desktop", "Computer"], ["phone", "Phone"]]} onChange={setWidth} />
          </div>
          <p className="text-xs text-zinc-400 xl:ml-auto">Sample event. Names and prices are made up.</p>
        </div>
      </div>
      <div data-lenis-prevent="true" className="flex-1 overflow-y-auto">
        <div className={width === "phone" ? "mx-auto max-w-[390px]" : ""}>
          <SiteRenderer content={{ ...p.content, theme }} info={p.info} tickets={<TicketForm {...p.form} />} />
        </div>
      </div>
    </div>
  );
}
