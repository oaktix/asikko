import type { CSSProperties, ReactNode } from "react";
import { isEmptySection, type SiteContent, type SiteSection } from "@/lib/sites/content";
import { themeColors } from "@/lib/sites/theme";
import type { SiteEventInfo } from "@/lib/sites/info";
import Countdown from "./Countdown";
import SiteDepartures from "./SiteDepartures";
import SiteMotion from "./SiteMotion";
import VideoPlayer from "./VideoPlayer";

const FONTS = {
  modern: { heading: "var(--font-heading), sans-serif", body: "var(--font-sans), sans-serif" },
  classic: { heading: "Georgia, 'Times New Roman', serif", body: "var(--font-sans), sans-serif" },
  mono: { heading: "var(--font-mono), monospace", body: "var(--font-sans), sans-serif" },
};
const RADIUS = { concert: "4px", conference: "12px", celebration: "2px", faith: "18px", party: "0px", festival: "20px", art: "0px", sports: "6px", stage: "3px", transport: "14px" };

type Layout = SiteContent["theme"]["layout"];
type Hero = Extract<SiteSection, { type: "hero" }>;
const headingFont = { fontFamily: "var(--site-heading)" };
const soft = { color: "var(--soft)" };
const line = { borderColor: "var(--line)" };
const anchor = (s: SiteSection, firstTickets?: string) => (s.id === firstTickets ? "tickets" : `s-${s.id}`);

/** Draws a website from its content. Used by live sites, the editor and template previews. */
export default function SiteRenderer({
  content,
  info,
  tickets,
  preview = false,
}: {
  content: SiteContent;
  info: SiteEventInfo;
  tickets: ReactNode;
  /** Editor only: mark empty sections instead of leaving them out. */
  preview?: boolean;
}) {
  const { theme, brand, contact } = content;
  const c = themeColors(theme.mode, theme.accent);
  const layout = theme.layout;
  const vars = {
    "--accent": c.accent,
    "--on-accent": c.onAccent,
    "--accent-text": c.accentText,
    "--bg": c.bg,
    "--panel": c.panel,
    "--ink": c.ink,
    "--soft": c.soft,
    "--line": c.line,
    "--radius": RADIUS[layout],
    "--site-heading": FONTS[theme.font].heading,
    background: c.bg,
    color: c.ink,
    fontFamily: FONTS[theme.font].body,
  } as CSSProperties;

  // Only transport routes have trips to list.
  const shown = content.sections.filter((s) => preview || !(isEmptySection(s) || (s.type === "departures" && !info.departures)));
  const firstTickets = shown.find((s) => s.type === "tickets")?.id;
  const buttonLabel = info.free ? "RSVP" : "Get tickets";
  const menu = shown.filter((s) => s.title && !["hero", "countdown", "tickets"].includes(s.type) && !isEmptySection(s)).slice(0, 5);
  const siteName = brand.name || info.title;
  const button = (label: string, className = "") =>
    firstTickets ? (
      <a href="#tickets" data-magnet="" className={`inline-flex min-h-11 items-center justify-center rounded-[var(--radius)] px-6 font-bold ${className}`} style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
        {label}
      </a>
    ) : null;

  return (
    <SiteMotion level={theme.motion} signature={`${layout}|${shown.map((s) => s.id).join()}`} style={vars} className="@container min-h-full [overflow-wrap:anywhere]">
      <nav aria-label="Website" className="flex min-h-16 items-center gap-4 border-b px-5 py-2.5 @3xl:px-10" style={line}>
        <a href="#top" className="mr-auto flex min-h-11 min-w-0 items-center">
          {brand.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logo} alt={siteName} className="h-9 w-auto max-w-40 object-contain" />
          ) : (
            <span className="truncate font-bold" style={headingFont}>{siteName}</span>
          )}
        </a>
        <div className="hidden items-center gap-6 @4xl:flex">
          {menu.map((s) => (
            <a key={s.id} href={`#${anchor(s)}`} className="inline-flex min-h-11 items-center text-sm font-semibold hover:underline">{s.title}</a>
          ))}
        </div>
        {button(buttonLabel, "shrink-0 text-sm")}
      </nav>

      <div id="top">
        {shown.map((s) =>
          s.type === "hero" ? (
            <HeroSection key={s.id} s={s} layout={layout} font={theme.font} info={info} button={button(s.button || buttonLabel, "min-h-12 px-8")} />
          ) : (
            <section
              key={s.id}
              id={anchor(s, firstTickets)}
              className={`scroll-mt-4 px-5 @3xl:px-10 ${s.type === "countdown" ? "py-10" : "py-14 @3xl:py-20"}`}
              style={sectionStyle(s, layout)}
            >
              <div className={`mx-auto max-w-5xl ${centered(layout) ? "text-center" : ""}`}>
                <SectionBody s={s} layout={layout} info={info} tickets={tickets} preview={preview} />
              </div>
            </section>
          ),
        )}
      </div>
      <SiteFooter contact={contact} siteName={siteName} />
    </SiteMotion>
  );
}

const centered = (l: Layout) => l === "celebration";

function sectionStyle(s: SiteSection, layout: Layout): CSSProperties | undefined {
  if (s.type === "countdown") {
    return ["party", "concert", "sports"].includes(layout)
      ? { background: "var(--accent)", color: "var(--on-accent)" }
      : { background: "var(--panel)" };
  }
  if (layout === "transport") return ["highlights", "tickets", "venue"].includes(s.type) ? { background: "var(--panel)" } : undefined;
  return s.type === "tickets" || s.type === "schedule" || s.type === "sponsors" ? { background: "var(--panel)" } : undefined;
}

/* eslint-disable @next/next/no-img-element -- organizer images come from any https host */
const HEADLINE_MAX: Record<Layout, number> = {conference: 3.75, celebration: 3.75, faith: 3, party: 6, festival: 6, art: 4.5, sports: 3.75, stage: 6, concert: 4.5, transport: 4.5};
/** Rough width of one letter, in ems, for each heading font. */
const LETTER = { modern: 1.02, classic: 0.66, mono: 0.66 };
/** Word length in average letters: m and w are wide, i and l are narrow. */
const wordWidth = (word: string) => [...word].reduce((sum, ch) => sum + (/[mw]/i.test(ch) ? 1.5 : /[iljtf1.,'’!]/i.test(ch) ? 0.65 : 1), 0);

/** Sized so the longest word always fits on one line, whatever the title is. */
function Headline({ text, fit, className, wrap, color }: { text: string; fit: { max: number; letter: number }; className: string; wrap: string; color?: string }) {
  const longest = Math.max(4, ...text.split(/\s+/).map(wordWidth));
  return (
    <div className={`w-full [container-type:inline-size] ${wrap}`}>
      <h1 className={className} style={{ ...headingFont, color, fontSize: `min(${fit.max}rem, calc(1.6rem + 6.5cqw), ${(100 / (longest * fit.letter)).toFixed(2)}cqw)` }}>{text}</h1>
    </div>
  );
}

function HeroSection({ s, layout, font, info, button }: { s: Hero; layout: Layout; font: SiteContent["theme"]["font"]; info: SiteEventInfo; button: ReactNode }) {
  const caps = layout === "party" || layout === "sports" ? 1.18 : 1;
  const fit = { max: HEADLINE_MAX[layout], letter: LETTER[font] * caps };
  const title = s.title || info.title;
  const image = s.image || info.image;
  const tagline = s.text && <p className="mt-5 max-w-2xl text-lg leading-relaxed @3xl:text-xl">{s.text}</p>;

  if (layout === "conference") {
    return (
      <header className="grid @4xl:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col justify-center px-5 py-14 @3xl:px-10 @4xl:py-24">
          <Headline text={title} fit={fit} className="site-rise text-balance font-extrabold leading-[1.05]" wrap="" />
          <div className="site-rise site-late" style={soft}>{tagline}</div>
          <dl className="mt-8 grid gap-4 border-y py-5 @xl:grid-cols-3" style={line}>
            {[["Date", info.date], ["Starts", info.time], ["Venue", info.venue]].map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm" style={soft}>{k}</dt>
                <dd className="mt-0.5 font-bold">{v}</dd>
              </div>
            ))}
          </dl>
          {button && <div className="mt-8">{button}</div>}
        </div>
        <Picture src={image} motion="drift" className="min-h-72 @4xl:min-h-[36rem]" />
      </header>
    );
  }

  if (layout === "celebration") {
    return (
      <header className="px-5 pb-16 pt-12 text-center @3xl:pt-16">
        <Picture src={image} className="site-arch mx-auto aspect-[4/5] w-full max-w-72 rounded-t-full @3xl:max-w-80" />
        <Headline text={title} fit={fit} className="site-fade text-balance font-normal leading-[1.1]" wrap="mx-auto mt-10 max-w-4xl" color="var(--accent-text)" />
        {s.text && <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed" style={soft}>{s.text}</p>}
        <p className="mt-6 text-lg" style={headingFont}>{info.date}</p>
        <p style={soft}>{info.time}, {info.venue}</p>
        {button && <div className="mt-8">{button}</div>}
      </header>
    );
  }

  if (layout === "faith") {
    return (
      <header className="pb-14">
        <Picture src={image} motion="grow" className="h-72 @3xl:h-[30rem]" />
        <div className="site-rise relative mx-4 -mt-20 max-w-3xl rounded-[var(--radius)] px-6 py-9 @3xl:mx-auto @3xl:-mt-32 @3xl:px-12 @3xl:py-12" style={{ background: "var(--panel)" }}>
          <Headline text={title} fit={fit} className="text-balance font-bold leading-[1.1]" wrap="" />
          <div style={soft}>{tagline}</div>
          <p className="mt-6 font-bold" style={{ color: "var(--accent-text)" }}>{info.date}, {info.time}</p>
          <p style={soft}>{info.venue}</p>
          {button && <div className="mt-7">{button}</div>}
        </div>
      </header>
    );
  }

  if (layout === "party") {
    return (
      <header>
        <div data-spot="light" className="relative isolate grid min-h-[30rem] place-items-center overflow-hidden px-5 py-20 text-center @3xl:min-h-[38rem]">
          <Backdrop src={image} shade="rgba(0,0,0,.5)" />
          <div className="w-full text-white">
            <Headline text={title} fit={fit} className="site-pop text-balance font-extrabold uppercase leading-[.92]" wrap="mx-auto max-w-5xl" />
            {s.text && <p className="mx-auto mt-6 max-w-xl text-lg">{s.text}</p>}
            {button && <div className="mt-9">{button}</div>}
          </div>
        </div>
        <p className="flex flex-wrap justify-center gap-x-8 gap-y-1 border-y px-5 py-5 text-center text-lg font-extrabold" style={line}>
          <span>{info.date}</span><span>{info.time}</span><span>{info.venue}</span>
        </p>
        <div aria-hidden className="overflow-hidden py-5">
          <p data-drift="" className="w-max whitespace-nowrap text-5xl font-extrabold uppercase leading-none @3xl:text-7xl" style={{ ...headingFont, color: "var(--accent-text)" }}>
            {Array.from({ length: Math.max(4, Math.ceil(90 / (title.length + 2))) }, () => title).join("   ")}
          </p>
        </div>
      </header>
    );
  }

  if (layout === "festival") {
    return (
      <header style={{ background: "var(--accent)", color: "var(--on-accent)" }}>
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-12 @3xl:px-10 @3xl:pt-16">
          <Headline text={title} fit={fit} className="site-rise text-balance font-extrabold leading-[.95]" wrap="max-w-5xl" />
          <div className="site-rise site-late mt-7 grid gap-6 @3xl:grid-cols-[1fr_auto] @3xl:items-end">
            <div>
              {s.text && <p className="max-w-xl text-lg leading-relaxed @3xl:text-xl">{s.text}</p>}
              <p className="mt-4 font-bold">{info.date}<br />{info.venue}</p>
            </div>
            {invertedButton(button)}
          </div>
        </div>
        <Picture src={image} motion="drift" className="h-72 @3xl:h-[32rem]" />
      </header>
    );
  }

  if (layout === "art") {
    return (
      <header>
        <Picture src={image} motion="drift" className="h-[24rem] @3xl:h-[40rem]" />
        <div className="grid gap-8 px-5 py-12 @3xl:grid-cols-[1.6fr_1fr] @3xl:px-10 @3xl:py-16">
          <Headline text={title} fit={fit} className="site-fade text-balance font-normal leading-[1.02]" wrap="" />
          <div className="site-fade site-late @3xl:pt-3">
            {s.text && <p className="text-lg leading-relaxed" style={soft}>{s.text}</p>}
            <p className="mt-5 font-bold">{info.date}, {info.time}</p>
            <p style={soft}>{info.venue}</p>
            {button && <div className="mt-7">{button}</div>}
          </div>
        </div>
      </header>
    );
  }

  if (layout === "sports") {
    return (
      <header className="relative grid grid-cols-1 overflow-hidden @4xl:grid-cols-[1.1fr_1fr]">
        <div className="relative z-10 flex flex-col justify-center px-5 pb-12 pt-12 @3xl:px-10 @4xl:py-24">
          <Headline text={title} fit={fit} className="site-rise text-balance font-extrabold uppercase leading-[.95]" wrap="" />
          <div className="site-rise site-late" style={soft}>{tagline}</div>
          <p className="mt-7 text-lg font-extrabold" style={{ color: "var(--accent-text)" }}>{info.date}, {info.time}</p>
          <p style={soft}>{info.venue}</p>
          {button && <div className="mt-8">{button}</div>}
        </div>
        <Picture src={image} motion="drift" className="order-first min-h-64 [clip-path:polygon(0_0,100%_0,100%_84%,0_100%)] @4xl:order-none @4xl:min-h-[38rem] @4xl:[clip-path:polygon(18%_0,100%_0,100%_100%,0_100%)]" />
      </header>
    );
  }

  if (layout === "transport") {
    const next = info.departures?.find((d) => d.status === "open");
    const facts = next
      ? [["Next departure", next.day], ["Leaves", next.time], ["Fares from", next.from ? `₦${next.from.toLocaleString()}` : "Free"]]
      : info.departures
        ? [["Next departure", "Coming soon"]]
        : [["Date", info.date], ["Starts", info.time]];
    // Both names share a row, so size them to the longest word in either.
    const longest = Math.max(4, ...(info.route ? `${info.route.origin} ${info.route.destination}` : "").split(/[\s-]+/).map(wordWidth));
    const cityFont = { ...headingFont, fontSize: `min(1.875rem, ${(40 / (longest * LETTER[font])).toFixed(2)}cqw)` };
    return (
      <header className="relative isolate flex min-h-[34rem] flex-col justify-between gap-16 overflow-hidden px-5 pb-8 pt-12 @3xl:min-h-[45rem] @3xl:px-10 @3xl:pb-10 @3xl:pt-20">
        <Backdrop src={image} shade="linear-gradient(100deg, rgba(0,0,0,.82), rgba(0,0,0,.55) 45%, rgba(0,0,0,.08) 80%)" />
        <div className="mx-auto w-full max-w-6xl text-white">
          <Headline text={title} fit={fit} className="site-rise text-balance font-extrabold leading-none" wrap="max-w-3xl" />
          {s.text && <p className="site-rise site-late mt-5 max-w-lg text-lg leading-relaxed @3xl:text-xl">{s.text}</p>}
          {button && <div className="mt-8">{button}</div>}
        </div>
        {/* A boarding pass: two rounded halves meeting on a dashed tear line. */}
        <div className="site-rise site-late mx-auto grid w-full max-w-6xl grid-cols-1 @4xl:grid-cols-[1.2fr_1fr]" style={{ color: "var(--ink)" }}>
          <div className="flex items-center rounded-2xl p-6 @3xl:px-8" style={{ background: "var(--panel)" }}>
            {info.route ? (
              <div className="w-full [container-type:inline-size]"><div className="flex items-center gap-4 @3xl:gap-6">
                <p className="min-w-0"><span className="block text-sm" style={soft}>From</span><strong className="block font-extrabold leading-tight" style={cityFont}>{info.route.origin}</strong></p>
                <span aria-hidden className="flex min-w-10 flex-1 items-center">
                  <span className="h-3 w-3 rounded-full border-2" style={{ borderColor: "var(--accent)" }} />
                  <span className="flex-1 border-t-2 border-dashed" style={{ borderColor: "var(--accent)" }} />
                  <span className="h-3 w-3 rounded-full" style={{ background: "var(--accent)" }} />
                </span>
                <p className="min-w-0 text-right"><span className="block text-sm" style={soft}>To</span><strong className="block font-extrabold leading-tight" style={cityFont}>{info.route.destination}</strong></p>
              </div></div>
            ) : (
              <p className="text-2xl font-extrabold" style={headingFont}>{info.venue}</p>
            )}
          </div>
          <dl className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-2xl border-t-2 border-dashed p-6 @3xl:px-8 @4xl:border-l-2 @4xl:border-t-0" style={{ background: "var(--panel)", borderColor: "var(--accent)" }}>
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm" style={soft}>{k}</dt>
                <dd className="mt-0.5 text-lg font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>
    );
  }

  if (layout === "stage") {
    return (
      <header className="relative isolate grid min-h-[34rem] place-items-center overflow-hidden px-5 py-20 text-center text-white @3xl:min-h-[42rem]">
        <Backdrop src={image} shade="radial-gradient(ellipse at 50% 35%, rgba(0,0,0,.45), rgba(0,0,0,.86))" />
        <div className="w-full max-w-4xl">
          <Headline text={title} fit={fit} className="text-balance font-bold leading-none" wrap="" />
          {s.text && <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed @3xl:text-xl">{s.text}</p>}
          <p className="mt-7 font-bold">{info.date}, {info.time}</p>
          <p>{info.venue}</p>
          {button && <div className="mt-8">{button}</div>}
        </div>
        <div aria-hidden className="site-curtain left-0 origin-left" />
        <div aria-hidden className="site-curtain right-0 origin-right" />
      </header>
    );
  }

  return (
    <header className="relative isolate flex min-h-[34rem] items-end overflow-hidden px-5 pb-12 pt-32 @3xl:min-h-[42rem] @3xl:px-10 @3xl:pb-16">
      <Backdrop src={image} shade="linear-gradient(to top, rgba(0,0,0,.9), rgba(0,0,0,.45) 55%, rgba(0,0,0,.15))" />
      <div className="mx-auto w-full max-w-5xl text-white">
        <Headline text={title} fit={fit} className="site-rise text-balance font-extrabold leading-none" wrap="max-w-4xl" />
        {tagline}
        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-5">
          {button}
          <p><strong className="block">{info.date}, {info.time}</strong>{info.venue}</p>
        </div>
      </div>
    </header>
  );
}

const invertedButton = (button: ReactNode) => button && <div className="[&>a]:!bg-[var(--on-accent)] [&>a]:!text-[var(--accent)]">{button}</div>;

function Picture({ src, className, motion }: { src: string; className: string; motion?: "drift" | "grow" }) {
  return (
    <div className={`relative w-full overflow-hidden ${className}`} style={src ? undefined : { background: "var(--accent)" }}>
      {src && <img src={src} alt="" data-parallax={motion} className="absolute inset-0 h-full w-full object-cover" />}
    </div>
  );
}
/** Dark enough behind white text whatever image an organizer picks. */
function Backdrop({ src, shade }: { src: string; shade: string }) {
  return (
    <>
      <div className="absolute inset-0 -z-20 bg-zinc-900">{src && <img src={src} alt="" data-parallax="drift" className="h-full w-full object-cover" />}</div>
      <div className="absolute inset-0 -z-10" style={{ background: shade }} />
    </>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function SectionBody({ s, layout, info, tickets, preview }: { s: Exclude<SiteSection, Hero>; layout: Layout; info: SiteEventInfo; tickets: ReactNode; preview: boolean }) {
  const heading = s.title && (
    <h2 data-m="rise" className="text-balance text-3xl font-extrabold leading-tight @3xl:text-4xl" style={{ ...headingFont, fontWeight: centered(layout) || layout === "art" ? 400 : undefined }}>{s.title}</h2>
  );
  if (s.type === "countdown") {
    return (
      <div className={`flex flex-col gap-5 @3xl:flex-row @3xl:items-center ${centered(layout) ? "items-center @3xl:justify-center @3xl:gap-14" : "@3xl:justify-between"}`}>
        {s.title && <h2 className="text-2xl font-extrabold" style={headingFont}>{s.title}</h2>}
        <Countdown startIso={info.startIso} />
      </div>
    );
  }
  if (preview && isEmptySection(s)) {
    return (
      <div className="rounded-[var(--radius)] border border-dashed p-6" style={{ borderColor: "var(--soft)" }}>
        {heading}
        <p className="mt-2 text-sm" style={soft}>Nothing here yet. This section stays hidden until you add something.</p>
      </div>
    );
  }
  if (s.type === "departures" && !info.departures) {
    return (
      <div className="rounded-[var(--radius)] border border-dashed p-6" style={{ borderColor: "var(--soft)" }}>
        {heading}
        <p className="mt-2 text-sm" style={soft}>Your trips show here once you add them under Departures. Until then this section stays hidden.</p>
      </div>
    );
  }
  if (s.type === "tickets" && !centered(layout)) {
    return (
      <div className="grid gap-x-12 @4xl:grid-cols-[1fr_1.25fr]">
        <div>
          {heading}
          {!info.departures && <p className="mt-4 font-bold">{info.date}, {info.time}</p>}
          <p className={info.departures ? "mt-4" : ""} style={soft}>{info.venue}</p>
        </div>
        <div className="@4xl:-mt-8"><Content s={s} layout={layout} info={info} tickets={tickets} /></div>
      </div>
    );
  }
  return (
    <>
      {heading}
      <Content s={s} layout={layout} info={info} tickets={tickets} />
    </>
  );
}

function Content({ s, layout, info, tickets }: { s: Exclude<SiteSection, Hero | { type: "countdown" }>; layout: Layout; info: SiteEventInfo; tickets: ReactNode }) {
  const mid = centered(layout) ? "mx-auto" : "";
  switch (s.type) {
    case "about":
      return <p data-m="rise" className={`mt-5 max-w-3xl whitespace-pre-line text-lg leading-relaxed ${mid}`} style={soft}>{s.text}</p>;
    case "schedule":
      return (
        <ol className={`relative mt-8 max-w-4xl text-left ${layout === "conference" ? "pl-6" : ""} ${mid}`}>
          {layout === "conference" && (
            <li aria-hidden className="absolute inset-y-0 left-0 w-1 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
              <span data-fill="" className="block h-full w-full origin-top" style={{ background: "var(--accent)" }} />
            </li>
          )}
          {s.items.filter((x) => x.title || x.time).map((x, i) => (
            <li key={i} data-m="rise" className="grid gap-1 border-t py-5 @2xl:grid-cols-[9rem_1fr] @2xl:gap-6" style={line}>
              <span className="font-bold tabular-nums" style={{ color: "var(--accent-text)" }}>{x.time}</span>
              <div>
                <h3 className="text-lg font-bold" style={headingFont}>{x.title}</h3>
                {x.text && <p className="mt-1" style={soft}>{x.text}</p>}
              </div>
            </li>
          ))}
        </ol>
      );
    case "speakers": {
      const people = s.items.filter((x) => x.name);
      // Without photos, music line-ups read better as a poster than as blank tiles.
      if (["concert", "party", "festival"].includes(layout) && !people.some((x) => x.image)) {
        return (
          <ul className="mt-8">
            {people.map((x, i) => (
              <li key={i} data-m="slide" className="flex flex-wrap items-baseline justify-between gap-x-6 border-t py-4" style={line}>
                <h3 className={`font-extrabold leading-tight ${i === 0 ? "text-4xl @3xl:text-6xl" : "text-2xl @3xl:text-4xl"}`} style={{ ...headingFont, color: i === 0 ? "var(--accent-text)" : undefined }}>{x.name}</h3>
                {x.role && <p style={soft}>{x.role}</p>}
              </li>
            ))}
          </ul>
        );
      }
      return (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 @3xl:grid-cols-4 @3xl:gap-x-6">
          {people.map((x, i) => (
            <li key={i} data-m="rise">
              {x.image ? (
                <div data-spot="" className="relative overflow-hidden rounded-[var(--radius)]">
                  <img src={x.image} alt={x.name} loading="lazy" className="aspect-[4/5] w-full object-cover" />
                </div>
              ) : (
                <div aria-hidden data-spot="" className="relative grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-[var(--radius)] text-5xl font-bold" style={{ ...headingFont, background: i % 2 ? "var(--panel)" : "var(--accent)", color: i % 2 ? "var(--accent-text)" : "var(--on-accent)" }}>
                  {initials(x.name)}
                </div>
              )}
              <h3 className="mt-3 font-bold leading-snug" style={headingFont}>{x.name}</h3>
              <p className="text-sm" style={soft}>{x.role}</p>
            </li>
          ))}
        </ul>
      );
    }
    case "video": {
      const items = s.items.filter((x) => x.url);
      return (
        <div className={`mt-8 grid items-start gap-6 ${items.length > 1 ? "@3xl:grid-cols-2" : ""}`}>
          {items.map((x, i) => <VideoPlayer key={x.url + i} url={x.url} caption={x.caption} cover={x.image} />)}
        </div>
      );
    }
    case "gallery":
      if (layout === "art") {
        return (
          <div data-lookbook="" className="mt-8">
            <div tabIndex={0} role="group" aria-label={s.title || "Gallery"} className="hide-scrollbar -mx-5 snap-x snap-mandatory overflow-x-auto px-5 @3xl:mx-0 @3xl:px-0">
              <ul className="flex w-max gap-4 @3xl:gap-8">
                {s.items.filter((x) => x.image).map((x, i) => (
                  <li key={i} className={`w-[76cqw] max-w-md shrink-0 snap-center ${i % 2 ? "@3xl:pt-16" : ""}`}>
                    <img src={x.image} alt={x.alt} loading="lazy" className="aspect-[3/4] w-full object-cover" />
                    {x.alt && <p className="mt-3 text-sm" style={soft}>{x.alt}</p>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      }
      // Phones swipe through the photos; larger screens see them all at once.
      return (
        <ul tabIndex={0} aria-label={s.title || "Gallery"} className="hide-scrollbar -mx-5 mt-8 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 @3xl:mx-0 @3xl:grid @3xl:grid-cols-4 @3xl:overflow-visible @3xl:px-0">
          {s.items.filter((x) => x.image).map((x, i) => (
            <li key={i} data-m="zoom" className={`w-[78%] shrink-0 snap-center @3xl:w-auto ${i === 0 && s.items.length > 3 ? "@3xl:col-span-2 @3xl:row-span-2" : ""}`}>
              <img src={x.image} alt={x.alt} loading="lazy" className="aspect-square h-full w-full rounded-[var(--radius)] object-cover" />
            </li>
          ))}
        </ul>
      );
    case "lineup": {
      const acts = s.items.filter((x) => x.name);
      const days = [...new Set(acts.map((x) => x.day))];
      return (
        <div className="mt-8 space-y-14">
          {days.map((day) => {
            const today = acts.filter((x) => x.day === day);
            const stages = [...new Set(today.map((x) => x.stage))];
            return (
              <div key={day}>
                {day && <h3 data-m="slide" className="border-b-4 pb-3 text-2xl font-extrabold @3xl:text-4xl" style={{ ...headingFont, borderColor: "var(--accent)" }}>{day}</h3>}
                <div className={`mt-6 grid gap-x-10 gap-y-9 ${stages.length > 1 ? "@3xl:grid-cols-2" : ""}`}>
                  {stages.map((stage) => (
                    <div key={stage} data-m="rise">
                      {stage && <h4 className="font-bold" style={{ color: "var(--accent-text)" }}>{stage}</h4>}
                      <ul className="mt-2">
                        {today.filter((x) => x.stage === stage).map((x, i) => (
                          <li key={i} className="flex items-baseline justify-between gap-4 border-b py-3" style={line}>
                            <span className="text-xl font-bold @3xl:text-2xl" style={headingFont}>{x.name}</span>
                            <span className="shrink-0 tabular-nums" style={soft}>{x.time}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    case "highlights":
      return (
        <dl className="mt-8 grid grid-cols-1 gap-x-8 gap-y-8 @md:grid-cols-2 @3xl:grid-cols-4">
          {s.items.filter((x) => x.value || x.label).map((x, i) => (
            <div key={i} data-m="rise" className="flex flex-col border-t-2 pt-4" style={{ borderColor: "var(--accent)" }}>
              <dt className="order-2 mt-2 font-bold">{x.label}</dt>
              <dd data-count="" className="order-1 font-sans text-4xl font-extrabold leading-none tabular-nums [overflow-wrap:normal]" style={{ color: "var(--accent-text)" }}>{x.value}</dd>
              {x.text && <dd className="order-3 mt-1 text-sm" style={soft}>{x.text}</dd>}
            </div>
          ))}
        </dl>
      );
    case "reviews":
      return (
        <ul className={`mt-8 grid gap-x-10 gap-y-10 ${s.items.length > 1 ? "@3xl:grid-cols-2" : ""}`}>
          {s.items.filter((x) => x.quote).map((x, i) => (
            <li key={i} data-m="rise">
              <figure>
                <blockquote className="text-balance text-2xl leading-snug" style={headingFont}>&ldquo;{x.quote}&rdquo;</blockquote>
                {x.name && <figcaption className="mt-3" style={soft}>{x.name}</figcaption>}
              </figure>
            </li>
          ))}
        </ul>
      );
    case "sponsors":
      return (
        <ul className={`mt-8 flex flex-wrap items-center gap-x-10 gap-y-6 ${centered(layout) ? "justify-center" : ""}`}>
          {s.items.filter((x) => x.name || x.image).map((x, i) => {
            const logo = x.image ? <img src={x.image} alt={x.name} loading="lazy" className="h-14 w-auto max-w-44 object-contain" /> : <span className="text-xl font-bold" style={headingFont}>{x.name}</span>;
            return <li key={i}>{x.url ? <a href={x.url} target="_blank" rel="noopener nofollow" className="inline-flex min-h-11 items-center">{logo}</a> : logo}</li>;
          })}
        </ul>
      );
    case "faq":
      return (
        <div className={`mt-6 max-w-3xl text-left ${mid}`}>
          {s.items.filter((x) => x.q).map((x, i) => (
            <details key={i} className="border-b py-3" style={line}>
              <summary className="min-h-11 cursor-pointer content-center font-bold marker:text-[var(--accent-text)]">{x.q}</summary>
              <p className="mb-2 mt-1 whitespace-pre-line leading-relaxed" style={soft}>{x.a}</p>
            </details>
          ))}
        </div>
      );
    case "venue":
      return (
        <div className={`mt-6 grid gap-7 ${info.address && !centered(layout) ? "@3xl:grid-cols-2" : ""}`}>
          <div>
            <p className="text-xl font-bold">{info.venue}</p>
            {info.address && (
              <>
                <p className="mt-1" style={soft}>{info.address}</p>
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${info.venue}, ${info.address}`)}`} target="_blank" rel="noopener" className="mt-2 inline-flex min-h-11 items-center font-bold underline" style={{ color: "var(--accent-text)" }}>
                  Get directions
                </a>
              </>
            )}
            {s.text && <p className="mt-3 whitespace-pre-line" style={soft}>{s.text}</p>}
          </div>
          {info.address && (
            <iframe title="Venue map" loading="lazy" src={`https://maps.google.com/maps?q=${encodeURIComponent(info.address)}&z=14&output=embed`} className="h-72 w-full rounded-[var(--radius)] border-0" />
          )}
        </div>
      );
    case "departures":
      return (
        <>
          {s.text && <p className={`mt-3 max-w-2xl ${mid}`} style={soft}>{s.text}</p>}
          <SiteDepartures departures={info.departures ?? []} />
        </>
      );
    case "tickets":
      return (
        <>
          {s.text && <p className={`mt-3 max-w-2xl ${mid}`} style={soft}>{s.text}</p>}
          <div className={`mt-8 max-w-xl rounded-[var(--radius)] bg-white p-5 text-left text-zinc-900 @2xl:p-7 ${mid}`} style={{ "--form-accent": "var(--accent)", "--form-on-accent": "var(--on-accent)" } as CSSProperties}>
            {tickets}
          </div>
        </>
      );
  }
}

const SOCIALS = [["instagram", "Instagram"], ["facebook", "Facebook"], ["x", "X"], ["tiktok", "TikTok"], ["youtube", "YouTube"]] as const;

function SiteFooter({ contact, siteName }: { contact: SiteContent["contact"]; siteName: string }) {
  const digits = (s: string) => s.replace(/[^\d]/g, "");
  // wa.me needs an international number; Nigerian numbers are usually typed with a leading 0.
  const wa = digits(contact.whatsapp).replace(/^0/, "234");
  const links: [string, string][] = [
    ...(contact.email ? [[contact.email, `mailto:${contact.email}`] as [string, string]] : []),
    ...(contact.phone ? [[contact.phone, `tel:${contact.phone.replace(/[^+\d]/g, "")}`] as [string, string]] : []),
    ...(wa ? [["WhatsApp", `https://wa.me/${wa}`] as [string, string]] : []),
    ...SOCIALS.filter(([k]) => contact[k]).map(([k, label]) => [label, contact[k]] as [string, string]),
  ];
  return (
    <footer className="border-t px-5 py-10 @3xl:px-10" style={line}>
      <div className="mx-auto flex max-w-5xl flex-col gap-6 @3xl:flex-row @3xl:items-end @3xl:justify-between">
        <div>
          <p className="text-lg font-bold" style={headingFont}>{siteName}</p>
          {links.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-x-6">
              {links.map(([label, href]) => (
                <li key={label}>
                  <a href={href} {...(href.startsWith("https") ? { target: "_blank", rel: "noopener" } : {})} className="inline-flex min-h-11 items-center underline underline-offset-4">{label}</a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="text-sm" style={soft}>
          Website and tickets by <a href="https://asikko.com" className="font-bold underline">Asikko</a>
        </p>
      </div>
    </footer>
  );
}
