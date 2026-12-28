/** Every colour on an event website is worked out from one accent colour. */
export const PALETTES = [
  { name: "Flame", accent: "#FF3D1F" },
  { name: "Marigold", accent: "#F2A900" },
  { name: "Palm", accent: "#1F7A4D" },
  { name: "Lagoon", accent: "#0E7C86" },
  { name: "Cobalt", accent: "#1D4ED8" },
  { name: "Violet", accent: "#7C3AED" },
  { name: "Hibiscus", accent: "#DB2777" },
  { name: "Wine", accent: "#9F1239" },
] as const;

export const isCustomAccent = (accent: string) => !PALETTES.some((p) => p.accent.toLowerCase() === accent.toLowerCase());

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hex = (c: Rgb) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => v + (y[i] - v) * t) as Rgb);
};
const luminance = (color: string) => {
  const [r, g, b] = rgb(color).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const textOn = (bg: string) => (contrast("#ffffff", bg) >= contrast("#0b0b0c", bg) ? "#ffffff" : "#0b0b0c");

/** The accent, moved toward `ink` only as far as needed to be readable as text. */
function readable(accent: string, bg: string, ink: string) {
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mix(accent, ink, t);
    if (contrast(c, bg) >= 4.5) return c;
  }
  return ink;
}

export function themeColors(mode: "light" | "dark", accent: string) {
  const dark = mode === "dark";
  const base = dark ? "#0b0b0c" : "#ffffff";
  const bg = mix(base, accent, dark ? 0.05 : 0.025);
  const panel = mix(base, accent, dark ? 0.12 : 0.08);
  const ink = dark ? "#f8f6f2" : mix("#121214", accent, 0.1);
  return {
    bg,
    panel,
    ink,
    soft: mix(ink, bg, 0.28),
    line: mix(ink, bg, 0.82),
    accent,
    onAccent: textOn(accent),
    accentText: readable(accent, panel, ink),
  };
}
