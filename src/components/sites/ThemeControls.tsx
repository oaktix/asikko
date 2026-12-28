"use client";

import { PALETTES, isCustomAccent } from "@/lib/sites/theme";
import type { SiteContent } from "@/lib/sites/content";

type Theme = SiteContent["theme"];
const FONTS: [Theme["font"], string][] = [["modern", "Modern"], ["classic", "Classic"], ["mono", "Technical"]];

export default function ThemeControls({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void }) {
  const custom = isCustomAccent(theme.accent);
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-4 text-white">
      <fieldset>
        <legend className="mb-1 text-xs font-bold text-zinc-300">Colour</legend>
        <div className="flex flex-wrap">
          {PALETTES.map((c) => {
            const on = c.accent.toLowerCase() === theme.accent.toLowerCase();
            return (
              <button key={c.name} type="button" title={c.name} aria-label={c.name} aria-pressed={on} onClick={() => onChange({ ...theme, accent: c.accent })} className="grid h-11 w-11 place-items-center">
                <span className={`h-7 w-7 rounded-full ${on ? "ring-2 ring-white ring-offset-2 ring-offset-black" : ""}`} style={{ background: c.accent }} />
              </button>
            );
          })}
          <label title="Pick your own" className="relative grid h-11 w-11 cursor-pointer place-items-center">
            <span
              className={`h-7 w-7 rounded-full ${custom ? "ring-2 ring-white ring-offset-2 ring-offset-black" : ""}`}
              style={{ background: custom ? theme.accent : "conic-gradient(#f43f5e,#f59e0b,#22c55e,#06b6d4,#6366f1,#f43f5e)" }}
            />
            <input type="color" aria-label="Pick your own colour" value={theme.accent} onChange={(e) => onChange({ ...theme, accent: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
        </div>
      </fieldset>
      <Choice label="Style" value={theme.mode} options={[["light", "Light"], ["dark", "Dark"]]} onChange={(mode) => onChange({ ...theme, mode })} />
      <Choice label="Font" value={theme.font} options={FONTS} onChange={(font) => onChange({ ...theme, font })} />
      <Choice label="Motion" value={theme.motion} options={[["full", "Full"], ["subtle", "Subtle"], ["off", "Off"]]} onChange={(motion) => onChange({ ...theme, motion })} />
    </div>
  );
}

export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-bold text-zinc-300">{label}</legend>
      <div className="flex rounded-lg border border-white/15 p-0.5">
        {options.map(([v, name]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={`min-h-10 rounded-md px-3 text-sm font-semibold ${v === value ? "bg-white text-black" : "text-zinc-300 hover:text-white"}`}>
            {name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
