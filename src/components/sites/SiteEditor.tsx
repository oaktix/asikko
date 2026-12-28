"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, ImagePlus, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import SiteRenderer, { type SiteEventInfo } from "./SiteRenderer";
import {
  SECTION_LABELS,
  TEMPLATES,
  applyTemplate,
  newSection,
  type SectionType,
  type SiteContent,
  type SiteSection,
} from "@/lib/sites/content";

type Item = Record<string, string>;
interface FieldDef { key: string; label: string; kind?: "long" | "image" | "url" }

/** What the editor shows for each kind of section. */
const FIELDS: Record<SectionType, { fields: FieldDef[]; item?: { label: string; fields: FieldDef[] } }> = {
  hero: { fields: [{ key: "title", label: "Headline" }, { key: "text", label: "Tagline", kind: "long" }, { key: "image", label: "Background image", kind: "image" }, { key: "button", label: "Button text" }] },
  about: { fields: [{ key: "title", label: "Heading" }, { key: "text", label: "Text", kind: "long" }] },
  schedule: { fields: [{ key: "title", label: "Heading" }], item: { label: "session", fields: [{ key: "time", label: "Time" }, { key: "title", label: "Title" }, { key: "text", label: "Details", kind: "long" }] } },
  speakers: { fields: [{ key: "title", label: "Heading" }], item: { label: "person", fields: [{ key: "name", label: "Name" }, { key: "role", label: "Role" }, { key: "image", label: "Photo", kind: "image" }] } },
  gallery: { fields: [{ key: "title", label: "Heading" }], item: { label: "photo", fields: [{ key: "image", label: "Photo", kind: "image" }, { key: "alt", label: "Describe the photo" }] } },
  sponsors: { fields: [{ key: "title", label: "Heading" }], item: { label: "sponsor", fields: [{ key: "name", label: "Name" }, { key: "image", label: "Logo", kind: "image" }, { key: "url", label: "Website", kind: "url" }] } },
  faq: { fields: [{ key: "title", label: "Heading" }], item: { label: "question", fields: [{ key: "q", label: "Question" }, { key: "a", label: "Answer", kind: "long" }] } },
  venue: { fields: [{ key: "title", label: "Heading" }, { key: "text", label: "Directions or parking", kind: "long" }] },
  tickets: { fields: [{ key: "title", label: "Heading" }, { key: "text", label: "Text", kind: "long" }] },
};

const input = "mt-1 w-full rounded-lg border border-white/15 bg-black px-3 py-2.5 text-sm text-white outline-none focus-visible:border-[#FF3D1F]";
const icon = "grid h-11 w-11 shrink-0 place-items-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-30";

export default function SiteEditor(p: {
  event: { id: string; title: string; description: string | null; featured_image: string | null };
  info: SiteEventInfo;
  initial: SiteContent;
  subdomain: string;
  rootDomain: string;
  publishedAt: string | null;
}) {
  const [content, setContent] = useState(p.initial);
  const [saved, setSaved] = useState(p.initial);
  const [live, setLive] = useState(Boolean(p.publishedAt));
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(p.initial.sections[0]?.id ?? null);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const dirty = content !== saved;
  const address = `${p.subdomain}.${p.rootDomain}`;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const send = async (action: "save" | "publish" | "unpublish") => {
    setBusy(action);
    const sent = content;
    try {
      const res = await fetch("/api/organizer/sites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_id: p.event.id, action, content: sent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (action !== "unpublish") setSaved(sent);
      if (action !== "save") setLive(action === "publish");
      if (data.domain && !data.domain.ok) toast.warning("Published, but the address isn't connected", { description: data.domain.message });
      else toast.success(action === "save" ? "Draft saved" : action === "publish" ? "Your website is live" : "Website taken offline");
    } catch (err) {
      toast.error((err as Error).message || "Couldn't save. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const setSections = (fn: (s: SiteSection[]) => SiteSection[]) => setContent((c) => ({ ...c, sections: fn(c.sections) }));
  const patch = (sid: string, values: object) =>
    setSections((all) => all.map((s) => (s.id === sid ? ({ ...s, ...values } as SiteSection) : s)));
  const move = (i: number, by: number) =>
    setSections((all) => {
      const next = [...all];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/95 px-4 py-3 backdrop-blur md:mx-0 md:rounded-2xl md:border">
        <div className="min-w-0 flex-1 basis-full sm:basis-0">
          <p className="truncate text-sm font-bold text-white">{address}</p>
          <p className="text-xs text-zinc-400">{live ? "Live" : "Not published"}{dirty ? ", unsaved changes" : ""}</p>
        </div>
        {live && (
          <a href={`https://${address}`} target="_blank" rel="noopener" className="flex min-h-11 items-center gap-1.5 px-3 text-xs font-bold text-white">
            View <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
        {live && <button type="button" disabled={!!busy} onClick={() => void send("unpublish")} className="min-h-11 px-3 text-xs font-bold text-zinc-400">Unpublish</button>}
        <button type="button" disabled={!!busy || !dirty} onClick={() => void send("save")} className="min-h-11 rounded-full border border-white/15 px-5 text-xs font-bold text-white disabled:opacity-40">
          {busy === "save" ? "Saving..." : "Save draft"}
        </button>
        <button type="button" disabled={!!busy} onClick={() => void send("publish")} className="min-h-11 rounded-full bg-[#FF3D1F] px-6 text-xs font-bold text-white disabled:opacity-60">
          {busy === "publish" ? "Publishing..." : live ? "Publish changes" : "Publish"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#16181A] p-1 xl:hidden">
        {(["edit", "preview"] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className={`min-h-11 rounded-lg text-sm font-bold capitalize ${tab === t ? "bg-white text-black" : "text-zinc-400"}`}>
            {t}
          </button>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
        <div className={`space-y-4 ${tab === "edit" ? "" : "hidden xl:block"}`}>
          <Panel title="Look">
            <p className="text-xs font-bold text-zinc-300">Start from a template</p>
            <div className="grid grid-cols-3 gap-2">
              {TEMPLATES.map((t) => (
                <button key={t.key} type="button" onClick={() => setContent(applyTemplate(t.key, p.event, content))} className="min-h-11 rounded-lg border border-white/15 text-xs font-bold text-white hover:bg-white/10">
                  {t.name}
                </button>
              ))}
            </div>
            <p className="text-xs text-zinc-500">Switching keeps the text you&apos;ve written.</p>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs font-bold text-zinc-300">Style
                <select value={content.theme.mode} onChange={(e) => setContent({ ...content, theme: { ...content.theme, mode: e.target.value as "light" | "dark" } })} className={input}>
                  <option value="light">Light</option><option value="dark">Dark</option>
                </select>
              </label>
              <label className="text-xs font-bold text-zinc-300">Font
                <select value={content.theme.font} onChange={(e) => setContent({ ...content, theme: { ...content.theme, font: e.target.value as SiteContent["theme"]["font"] } })} className={input}>
                  <option value="modern">Modern</option><option value="classic">Classic</option><option value="mono">Technical</option>
                </select>
              </label>
              <label className="text-xs font-bold text-zinc-300">Colour
                <input type="color" value={content.theme.accent} onChange={(e) => setContent({ ...content, theme: { ...content.theme, accent: e.target.value } })} className="mt-1 h-11 w-full rounded-lg border border-white/15 bg-black p-1" />
              </label>
            </div>
          </Panel>

          {content.sections.map((s, i) => {
            const def = FIELDS[s.type];
            const data = s as unknown as Record<string, string> & { items?: Item[] };
            const items = data.items ?? [];
            const expanded = open === s.id;
            return (
              <section key={s.id} className="rounded-2xl border border-white/10 bg-[#16181A]">
                <div className="flex items-center p-1.5">
                  <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : s.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2.5 text-left text-sm font-bold text-white">
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${expanded ? "" : "-rotate-90"}`} aria-hidden />
                    <span className="truncate">{SECTION_LABELS[s.type]}</span>
                  </button>
                  <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={icon}><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" aria-label="Move down" disabled={i === content.sections.length - 1} onClick={() => move(i, 1)} className={icon}><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" aria-label={`Remove ${SECTION_LABELS[s.type]}`} onClick={() => confirm("Remove this section and its content?") && setSections((all) => all.filter((x) => x.id !== s.id))} className={icon}><Trash2 className="h-4 w-4" /></button>
                </div>
                {expanded && (
                  <div className="space-y-4 border-t border-white/10 p-4">
                    {def.fields.map((f) => <Field key={f.key} def={f} value={data[f.key] ?? ""} onChange={(v) => patch(s.id, { [f.key]: v })} />)}
                    {def.item && items.map((item, n) => (
                      <div key={n} className="space-y-3 rounded-xl border border-white/10 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold capitalize text-zinc-400">{def.item!.label} {n + 1}</span>
                          <button type="button" aria-label={`Remove ${def.item!.label} ${n + 1}`} onClick={() => patch(s.id, { items: items.filter((_, x) => x !== n) })} className={icon}><Trash2 className="h-4 w-4" /></button>
                        </div>
                        {def.item!.fields.map((f) => (
                          <Field key={f.key} def={f} value={item[f.key] ?? ""} onChange={(v) => patch(s.id, { items: items.map((x, y) => (y === n ? { ...x, [f.key]: v } : x)) })} />
                        ))}
                      </div>
                    ))}
                    {def.item && (
                      <button type="button" onClick={() => patch(s.id, { items: [...items, Object.fromEntries(def.item!.fields.map((f) => [f.key, ""]))] })} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 text-sm font-bold text-white">
                        <Plus className="h-4 w-4" aria-hidden /> Add {def.item.label}
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}

          <label className="block text-xs font-bold text-zinc-300">Add a section
            <select
              value=""
              disabled={content.sections.length >= 25}
              onChange={(e) => {
                const s = newSection(e.target.value as SectionType, crypto.randomUUID().slice(0, 12));
                setSections((all) => [...all, s]);
                setOpen(s.id);
              }}
              className={input}
            >
              <option value="">Choose a section</option>
              {(Object.keys(SECTION_LABELS) as SectionType[]).map((t) => <option key={t} value={t}>{SECTION_LABELS[t]}</option>)}
            </select>
          </label>

          <Panel title="Search and sharing">
            <Field def={{ key: "t", label: "Page title" }} value={content.seo.title} max={70} onChange={(v) => setContent({ ...content, seo: { ...content.seo, title: v } })} />
            <Field def={{ key: "d", label: "Description", kind: "long" }} value={content.seo.description} max={170} onChange={(v) => setContent({ ...content, seo: { ...content.seo, description: v } })} />
          </Panel>
        </div>

        <div className={tab === "preview" ? "" : "hidden xl:block"}>
          <div data-lenis-prevent="true" className="h-[75dvh] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 xl:sticky xl:top-24">
            <SiteRenderer
              content={content}
              info={p.info}
              tickets={<p className="py-8 text-center text-sm font-semibold text-zinc-600">Your live ticket form appears here.</p>}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-white/10 bg-[#16181A] p-4">
      <h2 className="text-sm font-bold text-white">{title}</h2>
      {children}
    </section>
  );
}

function Field({ def, value, onChange, max }: { def: FieldDef; value: string; onChange: (v: string) => void; max?: number }) {
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
      toast.error("Use a JPG, PNG or WEBP image up to 5MB.");
      return;
    }
    setBusy(true);
    const bucket = createClient().storage.from("event-banners");
    const name = `sites/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
    const { error } = await bucket.upload(name, file);
    setBusy(false);
    if (error) toast.error("The image didn't upload. Please try again.");
    else onChange(bucket.getPublicUrl(name).data.publicUrl);
  };

  if (def.kind === "image") {
    return (
      <div className="text-xs font-bold text-zinc-300">
        {def.label}
        <div className="mt-1 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value && <img src={value} alt="" className="h-14 w-14 rounded-lg object-cover" />}
          <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 text-sm text-white focus-within:border-[#FF3D1F]">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="h-4 w-4" aria-hidden />}
            {value ? "Replace" : "Upload"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
          </label>
          {value && <button type="button" aria-label={`Remove ${def.label}`} onClick={() => onChange("")} className={icon}><Trash2 className="h-4 w-4" /></button>}
        </div>
      </div>
    );
  }
  return (
    <label className="block text-xs font-bold text-zinc-300">
      {def.label}
      {def.kind === "long" ? (
        <textarea rows={4} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} className={input} />
      ) : (
        <input type={def.kind === "url" ? "url" : "text"} placeholder={def.kind === "url" ? "https://" : undefined} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} className={input} />
      )}
    </label>
  );
}
