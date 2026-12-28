import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { getOwnedEvent } from "@/lib/organizer/access";
import { orderReference } from "@/lib/checkout/quote";
import { subdomainProblem } from "@/lib/sites/domain";
import { applyTemplate, siteSchema } from "@/lib/sites/content";
import { getSitePrice } from "@/lib/sites/price";
import { registerSubdomain } from "@/lib/sites/vercel";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Choose an address and start the one-time payment. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);
  const subdomain = String(body.subdomain ?? "").trim().toLowerCase();
  const problem = subdomainProblem(subdomain);
  if (problem) return fail(problem);

  const admin = adminSupabase();
  const { data: site } = await admin.from("event_sites").select("id, paid_at").eq("event_id", owned.event.id).maybeSingle();
  if (site?.paid_at) return fail("This event's website is already paid for.");

  // An address someone chose but never paid for shouldn't be blocked for good.
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  await admin
    .from("event_sites")
    .delete()
    .eq("subdomain", subdomain)
    .is("paid_at", null)
    .neq("event_id", owned.event.id)
    .lt("updated_at", dayAgo);

  const { data: saved, error } = site
    ? await admin
        .from("event_sites")
        .update({ subdomain, updated_at: new Date().toISOString() })
        .eq("id", site.id)
        .select("id")
        .single()
    : await admin
        .from("event_sites")
        .insert({ event_id: owned.event.id, subdomain, draft: applyTemplate("concert", owned.event) })
        .select("id")
        .single();
  if (error?.code === "23505") return fail("That address is taken. Try another.", 409);
  if (error || !saved) {
    console.error("Site save failed:", error);
    return fail("Couldn't start your website. Please try again.", 500);
  }

  const amount = await getSitePrice(admin);
  const reference = orderReference("WEB");
  const { error: txError } = await admin.from("transactions").insert({
    reference,
    buyer_id: owned.userId,
    // No event and no vendor_net: this is Asikko revenue, never organizer balance.
    event_id: null,
    amount,
    platform_fee: amount,
    vendor_net: 0,
    status: "pending",
    payment_channel: JSON.stringify({
      is_site_purchase: true,
      site_id: saved.id,
      email: owned.email,
      user_id: owned.userId,
      event_title: owned.event.title,
      title: "Event website",
      detail: owned.event.title,
      return_path: `/organizer/events/${owned.event.id}/website`,
    }),
  });
  if (txError) {
    console.error("Site transaction failed:", txError);
    return fail("Couldn't start the payment. Please try again.", 500);
  }
  return NextResponse.json({ reference });
}

/** Save, publish or unpublish. Only for paid websites. */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const owned = await getOwnedEvent(String(body.event_id ?? ""));
  if (!owned) return fail("Event not found", 404);
  const admin = adminSupabase();
  const { data: site } = await admin
    .from("event_sites")
    .select("id, subdomain, paid_at")
    .eq("event_id", owned.event.id)
    .maybeSingle();
  if (!site?.paid_at) return fail("Pay for this website to edit it.", 402);

  const now = new Date().toISOString();
  if (body.action === "unpublish") {
    const { error } = await admin.from("event_sites").update({ published: null, published_at: null, updated_at: now }).eq("id", site.id);
    return error ? fail("Couldn't unpublish. Please try again.", 500) : NextResponse.json({ success: true });
  }

  const parsed = siteSchema.safeParse(body.content);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your content and try again.");
  const publish = body.action === "publish";
  const { error } = await admin
    .from("event_sites")
    .update({ draft: parsed.data, updated_at: now, ...(publish ? { published: parsed.data, published_at: now } : {}) })
    .eq("id", site.id);
  if (error) {
    console.error("Site update failed:", error);
    return fail("Couldn't save. Please try again.", 500);
  }
  const domain = publish ? await registerSubdomain(site.subdomain) : null;
  return NextResponse.json({ success: true, domain });
}
