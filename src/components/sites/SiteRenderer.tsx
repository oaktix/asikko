import type { CSSProperties, ReactNode } from "react";
import type { SiteContent, SiteSection } from "@/lib/sites/content";

export interface SiteEventInfo {
  date: string;
  time: string;
  venue: string;
  address: string | null;
}

const FONTS = {
  modern: { heading: "var(--font-heading), sans-serif", body: "var(--font-sans), sans-serif" },
  classic: { heading: "Georgia, 'Times New Roman', serif", body: "Georgia, 'Times New Roman', serif" },
  mono: { heading: "var(--font-mono), monospace", body: "var(--font-sans), sans-serif" },
};

/** Black or white, whichever reads better on the accent colour. */
function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? "#ffffff" : "#000000";
}

/** Draws a website from its content. Used by the live site and the editor preview. */
export default function SiteRenderer({ content, info, tickets }: { content: SiteContent; info: SiteEventInfo; tickets: ReactNode }) {
  const dark = content.theme.mode === "dark";
  const font = FONTS[content.theme.font];
  const vars = {
    "--accent": content.theme.accent,
    "--on-accent": textOn(content.theme.accent),
    "--bg": dark ? "#0B0B0C" : "#FFFFFF",
    "--panel": dark ? "#17181B" : "#F6F4F0",
    "--ink": dark ? "#F7F5F0" : "#17171A",
    "--soft": dark ? "#B4B2AD" : "#55524D",
    "--line": dark ? "#2C2D31" : "#E2DED6",
    "--site-heading": font.heading,
    background: "var(--bg)",
    color: "var(--ink)",
    fontFamily: font.body,
  } as CSSProperties;
  return (
    <div style={vars} className="@container min-h-full">
      {content.sections.map((s) => (
        <Section key={s.id} s={s} info={info} tickets={tickets} />
      ))}
      <footer className="border-t px-6 py-8 text-center text-sm" style={{ borderColor: "var(--line)", color: "var(--soft)" }}>
        Website and tickets by{" "}
        <a href="https://asikko.com" className="font-bold underline">
          Asikko
        </a>
      </footer>
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return children ? (
    <h2 className="text-balance text-3xl font-extrabold leading-tight @2xl:text-4xl" style={{ fontFamily: "var(--site-heading)" }}>
      {children}
    </h2>
  ) : null;
}
/* eslint-disable @next/next/no-img-element -- organizer images come from any https host */
function Img({ src, alt, className }: { src: string; alt: string; className: string }) {
  return src ? <img src={src} alt={alt} loading="lazy" className={className} /> : <div className={className} style={{ background: "var(--line)" }} />;
}

function Section({ s, info, tickets }: { s: SiteSection; info: SiteEventInfo; tickets: ReactNode }) {
  if (s.type === "hero") {
    return (
      <header className="relative isolate flex min-h-[70vh] items-end overflow-hidden px-6 pb-14 pt-28 @2xl:px-10">
        {s.image && <img src={s.image} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />}
        <div
          className="absolute inset-0 -z-10"
          style={{ background: s.image ? "linear-gradient(to top, rgba(0,0,0,.88), rgba(0,0,0,.35))" : "var(--panel)" }}
        />
        <div className="mx-auto w-full max-w-5xl" style={{ color: s.image ? "#fff" : "var(--ink)" }}>
          <p className="font-bold">{info.date}, {info.time}</p>
          <h1 className="mt-3 max-w-4xl text-balance text-5xl font-extrabold leading-[1.02] @2xl:text-7xl" style={{ fontFamily: "var(--site-heading)" }}>
            {s.title}
          </h1>
          {s.text && <p className="mt-5 max-w-2xl text-lg opacity-90">{s.text}</p>}
          <p className="mt-3 opacity-90">{info.venue}</p>
          {s.button && (
            <a href="#tickets" className="mt-8 inline-flex min-h-12 items-center rounded-xl px-7 font-bold" style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
              {s.button}
            </a>
          )}
        </div>
      </header>
    );
  }

  const panel = s.type === "tickets" || s.type === "schedule";
  return (
    <section id={s.type === "tickets" ? "tickets" : undefined} className="scroll-mt-4 px-6 py-16 @2xl:px-10 @2xl:py-20" style={{ background: panel ? "var(--panel)" : undefined }}>
      <div className="mx-auto max-w-5xl">
        <Heading>{s.title}</Heading>
        <Body s={s} info={info} tickets={tickets} />
      </div>
    </section>
  );
}

function Body({ s, info, tickets }: { s: Exclude<SiteSection, { type: "hero" }>; info: SiteEventInfo; tickets: ReactNode }) {
  const soft = { color: "var(--soft)" };
  switch (s.type) {
    case "about":
      return <p className="mt-5 max-w-3xl whitespace-pre-line text-lg leading-relaxed" style={soft}>{s.text}</p>;
    case "schedule":
      return (
        <ol className="mt-8">
          {s.items.map((x, i) => (
            <li key={i} className="grid gap-1 border-t py-5 @2xl:grid-cols-[10rem_1fr] @2xl:gap-6" style={{ borderColor: "var(--line)" }}>
              <span className="font-bold" style={soft}>{x.time}</span>
              <div>
                <h3 className="text-lg font-bold">{x.title}</h3>
                {x.text && <p className="mt-1" style={soft}>{x.text}</p>}
              </div>
            </li>
          ))}
        </ol>
      );
    case "speakers":
      return (
        <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 @3xl:grid-cols-4">
          {s.items.map((x, i) => (
            <li key={i}>
              <Img src={x.image} alt={x.name} className="aspect-[4/5] w-full rounded-xl object-cover" />
              <h3 className="mt-3 font-bold">{x.name}</h3>
              <p className="text-sm" style={soft}>{x.role}</p>
            </li>
          ))}
        </ul>
      );
    case "gallery":
      return (
        <ul className="mt-8 grid grid-cols-2 gap-3 @3xl:grid-cols-3">
          {s.items.map((x, i) => (
            <li key={i}><Img src={x.image} alt={x.alt} className="aspect-square w-full rounded-xl object-cover" /></li>
          ))}
        </ul>
      );
    case "sponsors":
      return (
        <ul className="mt-8 flex flex-wrap items-center gap-8">
          {s.items.map((x, i) => {
            const logo = x.image ? <img src={x.image} alt={x.name} loading="lazy" className="h-14 w-auto max-w-44 object-contain" /> : <span className="text-lg font-bold">{x.name}</span>;
            return <li key={i}>{x.url ? <a href={x.url} target="_blank" rel="noopener nofollow">{logo}</a> : logo}</li>;
          })}
        </ul>
      );
    case "faq":
      return (
        <div className="mt-6 max-w-3xl">
          {s.items.map((x, i) => (
            <details key={i} className="border-b py-4" style={{ borderColor: "var(--line)" }}>
              <summary className="min-h-11 cursor-pointer content-center font-bold">{x.q}</summary>
              <p className="mt-2 whitespace-pre-line leading-relaxed" style={soft}>{x.a}</p>
            </details>
          ))}
        </div>
      );
    case "venue":
      return (
        <div className="mt-5 grid gap-6 @3xl:grid-cols-2">
          <div>
            <p className="text-xl font-bold">{info.venue}</p>
            {info.address && <p className="mt-1" style={soft}>{info.address}</p>}
            {s.text && <p className="mt-4 whitespace-pre-line" style={soft}>{s.text}</p>}
          </div>
          {info.address && (
            <iframe
              title="Venue map"
              loading="lazy"
              src={`https://maps.google.com/maps?q=${encodeURIComponent(info.address)}&z=14&output=embed`}
              className="h-72 w-full rounded-xl border-0"
            />
          )}
        </div>
      );
    case "tickets":
      return (
        <>
          {s.text && <p className="mt-3 max-w-2xl" style={soft}>{s.text}</p>}
          <div className="mt-8 max-w-xl rounded-2xl bg-white p-5 text-zinc-900 @2xl:p-7">{tickets}</div>
        </>
      );
  }
}
