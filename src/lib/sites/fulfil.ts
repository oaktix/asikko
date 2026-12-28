import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { registrationShell, sendEmail } from "@/lib/email";
import { siteUrl } from "@/lib/checkout/public-form";
import { esc } from "@/lib/html";

/** Paid event website: unlock the editor. Safe to run again. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fulfilSitePurchase(supabase: SupabaseClient, tx: any, metadata: any): Promise<NextResponse> {
  const { error: txError } = await supabase
    .from("transactions")
    .update({ status: "success", paid_at: new Date().toISOString() })
    .eq("id", tx.id);
  if (txError) throw new Error(txError.message);

  const { data: unlocked, error } = await supabase
    .from("event_sites")
    .update({ paid_at: new Date().toISOString() })
    .eq("id", metadata.site_id)
    .is("paid_at", null)
    .select("event_id");
  if (error) throw new Error(error.message);
  if (!unlocked?.length) {
    console.error("Website was already paid for, check for a double payment:", metadata.site_id, tx.reference);
    return NextResponse.json({ success: true, site: true });
  }

  const link = `${siteUrl()}/organizer/events/${unlocked[0].event_id}/website`;
  await sendEmail(
    metadata.email,
    "Your event website is ready to build",
    registrationShell({
      emoji: "🌍",
      tagline: "Event websites",
      title: "Your website is unlocked",
      bodyHtml: `
        <h2 style="font-size:22px;color:#111111;margin:0 0 8px;">Let's build it</h2>
        <p style="font-size:14px;color:#7A7570;line-height:1.6;">Payment received. The website for <strong>${esc(metadata.event_title)}</strong> is unlocked. Pick a template, add your content and publish when you're happy.</p>
        <p style="margin:20px 0;"><a href="${link}" style="display:inline-block;padding:14px 28px;background:#FF3D1F;color:#fff;font-weight:700;text-decoration:none;border-radius:12px;">Open the editor</a></p>`,
    }),
  );
  return NextResponse.json({ success: true, site: true });
}
