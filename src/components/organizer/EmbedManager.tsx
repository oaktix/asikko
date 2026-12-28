"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Globe, Plus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export interface EmbedRow {
  id: string;
  name: string;
  origins: string[];
  page_url: string | null;
  active: boolean;
  orders: number;
  revenue: number;
}

const field =
  "mt-1 w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-zinc-900 outline-none focus-visible:border-flame-500 dark:border-white/15 dark:bg-white/5 dark:text-white";
const small =
  "min-h-11 rounded-full border border-white/10 bg-white/5 px-4 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-50";

export default function EmbedManager(p: { eventId: string; slug: string; siteUrl: string; embeds: EmbedRow[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Partial<EmbedRow> | null>(null);
  const [origins, setOrigins] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const open = (row: Partial<EmbedRow>) => {
    setEditing(row);
    setOrigins((row.origins ?? []).join("\n"));
    setError(null);
  };
  const send = async (method: "POST" | "PATCH", body: object) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/organizer/embeds", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setEditing(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const code = (id: string) =>
    `<div data-asikko-embed="${id}"><a href="${p.siteUrl}/events/${p.slug}">Get tickets on Asikko</a></div>\n<script async src="${p.siteUrl}/embed/v1.js"></script>`;
  const copy = async (id: string) => {
    await navigator.clipboard.writeText(code(id));
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => open({})}
        className="flex min-h-12 items-center gap-2 rounded-full bg-[#FF3D1F] px-6 text-sm font-bold text-white"
      >
        <Plus className="h-4 w-4" /> Add a website
      </button>
      {error && !editing && <p className="text-sm font-semibold text-[#FF3D1F]">{error}</p>}

      {p.embeds.length === 0 && (
        <div className="rounded-[20px] border border-white/10 bg-[#16181A] p-10 text-center">
          <Globe className="mx-auto h-10 w-10 text-zinc-500" />
          <p className="mt-3 font-bold text-white">No websites yet</p>
          <p className="mt-1 text-sm text-[#8D969E]">The form only appears on websites you list here.</p>
        </div>
      )}

      {p.embeds.map((e) => (
        <section key={e.id} className="space-y-4 rounded-[20px] border border-white/10 bg-[#16181A] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-heading text-lg font-bold text-white">
                {e.name}{" "}
                {!e.active && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase text-zinc-400">Off</span>}
              </h2>
              <p className="break-all text-xs text-[#8D969E]">{e.origins.join(", ")}</p>
            </div>
            <p className="text-right text-sm font-bold text-white">
              {e.orders} order{e.orders === 1 ? "" : "s"}
              <span className="block text-xs font-normal text-[#8D969E]">₦{e.revenue.toLocaleString()} earned</span>
            </p>
          </div>
          <pre className="overflow-x-auto rounded-xl bg-black p-4 text-xs text-zinc-300">{code(e.id)}</pre>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void copy(e.id)} className={`${small} flex items-center gap-2`}>
              {copied === e.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied === e.id ? "Copied" : "Copy code"}
            </button>
            <button type="button" onClick={() => open(e)} className={small}>Edit</button>
            <button type="button" onClick={() => setPreview(preview === e.id ? null : e.id)} className={small}>
              {preview === e.id ? "Hide preview" : "Preview"}
            </button>
            <button type="button" disabled={busy} onClick={() => void send("PATCH", { id: e.id, active: !e.active })} className={small}>
              {e.active ? "Turn off" : "Turn on"}
            </button>
          </div>
          {preview === e.id && (
            <div>
              <p className="mb-2 text-xs text-[#8D969E]">This is the real form. Anything you submit is a real registration.</p>
              <iframe src={`/embed/${e.id}`} title={`Preview of ${e.name}`} className="h-[640px] w-full rounded-xl bg-white" />
            </div>
          )}
        </section>
      ))}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? "Edit website" : "Add a website"}>
        <form
          className="space-y-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            void send(editing?.id ? "PATCH" : "POST", {
              id: editing?.id,
              event_id: p.eventId,
              name: editing?.name,
              page_url: editing?.page_url,
              origins: origins.split("\n"),
            });
          }}
        >
          <label className="block text-sm font-bold text-zinc-800 dark:text-zinc-200">
            Name
            <input required maxLength={80} value={editing?.name ?? ""} onChange={(ev) => setEditing({ ...editing, name: ev.target.value })} placeholder="Main site" className={field} />
          </label>
          <label className="block text-sm font-bold text-zinc-800 dark:text-zinc-200">
            Website address
            <textarea required rows={3} value={origins} onChange={(ev) => setOrigins(ev.target.value)} placeholder="https://www.example.com" className={field} />
            <span className="text-xs font-normal text-zinc-500">One per line, up to 5. With and without www are different websites.</span>
          </label>
          <label className="block text-sm font-bold text-zinc-800 dark:text-zinc-200">
            Page with the form (optional)
            <input type="url" value={editing?.page_url ?? ""} onChange={(ev) => setEditing({ ...editing, page_url: ev.target.value })} placeholder="https://www.example.com/tickets" className={field} />
            <span className="text-xs font-normal text-zinc-500">Buyers return here after paying.</span>
          </label>
          {error && <p role="alert" className="text-sm font-semibold text-flame-600">{error}</p>}
          <button disabled={busy} className="min-h-12 w-full rounded-xl bg-flame-500 font-bold text-white disabled:opacity-60">Save</button>
        </form>
      </Modal>
    </div>
  );
}
