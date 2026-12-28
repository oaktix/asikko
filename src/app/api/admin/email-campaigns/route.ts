import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminSupabase } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { sendCampaignEmail, type EmailAttachment } from "@/lib/email";
import { randomBytes } from "crypto";

async function authorizeAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null, allowed: false };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = profile?.role;
  return { user, allowed: role === "admin" || role === "super_admin" };
}

export async function POST(req: Request) {
  const { user, allowed } = await authorizeAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const {
    target,
    subject,
    body,
    recipientEmail,
    recipientName,
    recipients: recipientsPayload,
    attachments: attachmentsPayload,
  } = await req.json();

  if (!subject?.trim() || !body?.trim()) {
    return NextResponse.json({ error: "Subject and body are required." }, { status: 400 });
  }

  const admin = createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabaseSecretKey()
  );

  // Build recipients list
  let recipients: { email: string; name: string }[] = [];

  if (target === "individual") {
    if (Array.isArray(recipientsPayload) && recipientsPayload.length > 0) {
      recipients = recipientsPayload.map((r: { email: string; name?: string }) => ({
        email: r.email,
        name: r.name || r.email.split("@")[0],
      }));
    } else if (recipientEmail) {
      recipients = [{ email: recipientEmail, name: recipientName || recipientEmail.split("@")[0] }];
    } else {
      return NextResponse.json({ error: "At least one recipient is required for individual send." }, { status: 400 });
    }
  } else {
    if (target === "professionals") {
      const { data: profs } = await admin
        .from("professionals")
        .select("professional_name, email, user_id")
        .eq("status", "approved");

      const profRecipients: { email: string; name: string }[] = [];
      // Emails live in auth.users (the professionals.email column may hold the auth email).
      for (const p of profs || []) {
        if (p.email) {
          profRecipients.push({ email: p.email, name: p.professional_name });
        } else if (p.user_id) {
          const { data: authUser } = await admin.auth.admin.getUserById(p.user_id);
          if (authUser?.user?.email) {
            profRecipients.push({
              email: authUser.user.email,
              name: authUser.user.user_metadata?.full_name || p.professional_name,
            });
          }
        }
      }
      recipients = profRecipients;
    } else {
      // profiles has no email column — fetch IDs/names here, then resolve emails
      // from auth.users via the service-role admin SDK.
      const roleFilter = target === "attendees" ? "user" : target === "vendors" ? "vendor" : null;

      let { data: profiles } = await admin
        .from("profiles")
        .select("id, full_name")
        .eq(roleFilter ? "role" : "id", roleFilter ?? null);

      if (roleFilter) {
        ({ data: profiles } = await admin
          .from("profiles")
          .select("id, full_name")
          .eq("role", roleFilter));
      }

      const profileMap = new Map<string, string>();
      for (const p of profiles || []) {
        const { data: authUser } = await admin.auth.admin.getUserById(p.id);
        if (authUser?.user?.email) {
          profileMap.set(p.id, authUser.user.email);
        }
      }

      recipients = (profiles || []).map((p) => {
        const email = profileMap.get(p.id);
        if (!email) return null;
        return {
          email,
          name: p.full_name || email.split("@")[0] || "Member",
        };
      }).filter((r): r is { email: string; name: string } => r !== null);
    }
  }

  if (recipients.length === 0) {
    return NextResponse.json({ error: "No recipients found for the selected group." }, { status: 400 });
  }

  // Convert plain text body to HTML
  const bodyHtml = body
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");

  // Build Resend attachments from payload
  const attachments: EmailAttachment[] = (attachmentsPayload || []).map(
    (a: { filename: string; content: string; content_type: string; inline?: boolean }, idx: number) => ({
      filename: a.filename,
      content: a.content,
      content_type: a.content_type,
      // Inline images get a CID; documents do not
      ...(a.inline ? { content_id: `img_${idx}_${Date.now()}` } : {}),
    })
  );

  // Create campaign record (non-blocking — analytics table may not exist yet)
  let campaignId: string | null = null;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://asikko.com";

  try {
    const { data: campaign } = await admin
      .from("email_campaigns")
      .insert({
        subject,
        target,
        recipient_count: recipients.length,
        sent_by: user.id,
      })
      .select("id")
      .single();
    campaignId = campaign?.id ?? null;
  } catch {
    // Analytics table not yet migrated — skip silently
  }

  // Send emails
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  for (const r of recipients) {
    // Generate per-recipient tracking token
    let trackingPixelUrl: string | undefined;
    let trackingToken: string | undefined;

    if (campaignId) {
      try {
        const rawToken = `${campaignId}:${r.email}:${randomBytes(8).toString("hex")}`;
        trackingToken = Buffer.from(rawToken).toString("base64url");
        trackingPixelUrl = `${siteUrl}/api/email-tracking/open?t=${trackingToken}`;

        // Pre-insert "sent" event
        await admin.from("email_campaign_events").insert({
          campaign_id: campaignId,
          recipient_email: r.email,
          event_type: "sent",
          tracking_token: trackingToken,
        });
      } catch {
        // Non-blocking
      }
    }

    try {
      const ok = await sendCampaignEmail({
        to: r.email,
        recipientName: r.name,
        subject,
        bodyHtml,
        trackingPixelUrl,
        attachments: attachments.length > 0 ? attachments : undefined,
      });
      if (ok) sent++;
      else failed++;
    } catch (err) {
      failed++;
      errors.push(`${r.email}: ${(err as Error).message}`);
    }
  }

  // Update campaign with final counts
  if (campaignId) {
    try {
      await admin
        .from("email_campaigns")
        .update({ sent_count: sent, failed_count: failed })
        .eq("id", campaignId);
    } catch {
      // Non-blocking
    }
  }

  return NextResponse.json({ success: true, sent, failed, total: recipients.length, errors: errors.slice(0, 5) });
}
