import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { NextResponse } from "next/server";
import { Resend } from "resend";

export async function POST(req: Request) {
  try {
    const supabase = await createServerSupabase();
    
    // 1. Authenticate User
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { eventId, subject, message } = await req.json();
    if (!eventId || !subject || !message) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // 2. Verify Event Ownership
    const { data: event, error: eventError } = await supabase
      .from("events")
      .select("id, title, organizer_id")
      .eq("id", eventId)
      .eq("organizer_id", user.id)
      .single();

    if (eventError || !event) {
      return NextResponse.json({ error: "Event not found or not owned by you" }, { status: 404 });
    }

    // 3. Fetch Ticket Holders (service role bypasses RLS + resolves buyer emails
    //    via auth.users, since profiles has no email column).
    const admin = adminSupabase();
    const emailById = await buildEmailMap();

    const { data: tickets, error: ticketsError } = await admin
      .from("tickets")
      .select(`
        id,
        buyer_id,
        profiles:buyer_id (
          full_name
        )
      `)
      .eq("event_id", eventId);

    if (ticketsError) {
      return NextResponse.json({ error: "Failed to fetch event attendees" }, { status: 500 });
    }

    const recipients = (tickets || [])
      .map((t) => {
        const profile = t.profiles as { full_name?: string | null } | null;
        const buyerId = t.buyer_id as string | null | undefined;
        return {
          email: emailById.get(buyerId ?? "") ?? null,
          full_name: profile?.full_name ?? null,
        };
      })
      .filter((r) => r.email);

    // Deduplicate emails
    const uniqueRecipients = Array.from(new Set(recipients.map((r) => r.email)))
      .map((email) => recipients.find((r) => r.email === email));

    const recipientCount = uniqueRecipients.length;

    // 4. Create Email Log in DB
    const { error: logError } = await supabase
      .from("email_logs")
      .insert({
        sender_id: user.id,
        event_id: eventId,
        recipient_type: "attendees",
        recipient_count: recipientCount,
        subject,
        body_html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; rounded: 8px;">
          <h2 style="color: #E02C10;">${event.title} - Update</h2>
          <p style="white-space: pre-wrap; font-size: 16px; line-height: 1.6; color: #333;">${message}</p>
          <hr style="border: 0; border-top: 1px solid #eaeaea; margin: 20px 0;" />
          <p style="font-size: 12px; color: #666; text-align: center;">You received this because you purchased tickets to ${event.title}.</p>
        </div>`,
        status: "sent"
      })
      .select()
      .single();

    if (logError) {
      console.error("Log error:", logError);
      return NextResponse.json({ error: "Failed to log email communication" }, { status: 500 });
    }

    // 5. Dispatch broadcast updates using Resend
    const resend = new Resend(process.env.RESEND_API_KEY || 're_placeholder');
    
    if (uniqueRecipients && uniqueRecipients.length > 0) {
      await Promise.all(
        uniqueRecipients.map(async (recipient) => {
          if (recipient?.email) {
            try {
              await resend.emails.send({
                from: "ASIKKO <hello@asikko.com>",
                to: recipient.email,
                subject: `${event.title}: ${subject}`,
                html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 12px; background-color: #F5F0E8;">
                  <div style="background: linear-gradient(135deg, #FF3D1F 0%, #E02C10 100%); padding: 24px; text-align: center; border-radius: 8px 8px 0 0; color: #F5F0E8;">
                    <span style="font-size: 24px;">🎟️</span>
                    <h2 style="margin: 8px 0 0 0; font-size: 20px; color: #F5F0E8;">${event.title}</h2>
                  </div>
                  <div style="padding: 24px; color: #333333;">
                    <p style="font-size: 15px; font-weight: bold; margin-top: 0; color: #111111;">Hello ${recipient.full_name || "Valued Guest"},</p>
                    <p style="white-space: pre-wrap; font-size: 14px; line-height: 1.6; color: #525252; margin-bottom: 0;">${message}</p>
                  </div>
                  <hr style="border: 0; border-top: 1px solid #eaeaea; margin: 24px 0;" />
                  <p style="font-size: 11px; color: #737373; text-align: center; margin: 0;">
                    You received this broadcast update because you purchased tickets to <strong>${event.title}</strong>.<br/>
                    Need support? Reply to <a href="mailto:hello@asikko.com" style="color: #FF3D1F; text-decoration: underline;">hello@asikko.com</a>
                  </p>
                </div>`,
              });
            } catch (err) {
              console.error(`Failed to send broadcast email to ${recipient.email}:`, err);
            }
          }
        })
      );
    }

    return NextResponse.json({
      success: true,
      recipientCount,
      message: `Successfully sent broadcast to ${recipientCount} attendees!`
    });

  } catch (err: unknown) {
    console.error(err);
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
