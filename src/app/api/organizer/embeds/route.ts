import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";

const MAX_PER_EVENT = 20;

/** "https://www.example.com/page?x" to "https://www.example.com", or null. */
function toOrigin(raw: unknown): string | null {
  try {
    const url = new URL(String(raw).trim());
    const local = url.hostname === "localhost";
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    if (!local && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

type Parsed = { error: string } | { values: { name: string; origins: string[]; page_url: string | null } };

function parse(body: Record<string, unknown>): Parsed {
  const name = String(body.name ?? "").trim().slice(0, 80);
  if (!name) return { error: "Give this website a name." };
  const raw = Array.isArray(body.origins) ? body.origins.filter((o) => String(o).trim()) : [];
  const origins = [...new Set(raw.map(toOrigin))];
  if (origins.length === 0 || origins.includes(null)) {
    return { error: "Enter full website addresses starting with https://" };
  }
  if (origins.length > 5) return { error: "Add up to 5 addresses per website." };
  let page_url: string | null = null;
  if (String(body.page_url ?? "").trim()) {
    const origin = toOrigin(body.page_url);
    if (!origin || !origins.includes(origin)) return { error: "The page must be on one of the websites above." };
    page_url = String(body.page_url).trim();
  }
  return { values: { name, origins: origins as string[], page_url } };
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  const parsed = parse(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const admin = adminSupabase();
  const { count } = await admin
    .from("event_embeds")
    .select("id", { count: "exact", head: true })
    .eq("event_id", owned.event.id);
  if ((count ?? 0) >= MAX_PER_EVENT) {
    return NextResponse.json({ error: `An event can have up to ${MAX_PER_EVENT} websites.` }, { status: 400 });
  }
  const { error } = await admin.from("event_embeds").insert({ event_id: owned.event.id, ...parsed.values });
  if (error) {
    console.error("Embed insert failed:", error);
    return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const admin = adminSupabase();
  const { data: embed } = await admin
    .from("event_embeds")
    .select("id, event_id")
    .eq("id", String(body.id ?? ""))
    .maybeSingle();
  if (!embed || !(await getOwnedEvent(embed.event_id))) {
    return NextResponse.json({ error: "Website not found" }, { status: 404 });
  }

  let values: Record<string, unknown>;
  if (typeof body.active === "boolean") {
    values = { active: body.active };
  } else {
    const parsed = parse(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    values = parsed.values;
  }
  const { error } = await admin.from("event_embeds").update(values).eq("id", embed.id);
  if (error) return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500 });
  return NextResponse.json({ success: true });
}
