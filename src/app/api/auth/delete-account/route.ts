import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

export async function POST() {
  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = adminSupabase();

    // Deleting a profile cascades to its events and every ticket sold for them.
    // Never let an organizer erase tickets that belong to other people.
    const { data: events, error: eventsError } = await admin
      .from("events")
      .select("id")
      .eq("organizer_id", user.id);
    if (eventsError) throw new Error(eventsError.message);

    const eventIds = (events ?? []).map((e) => e.id as string);
    if (eventIds.length > 0) {
      const { count, error: ticketsError } = await admin
        .from("tickets")
        .select("id", { count: "exact", head: true })
        .in("event_id", eventIds)
        .neq("buyer_id", user.id);
      if (ticketsError) throw new Error(ticketsError.message);
      if ((count ?? 0) > 0) {
        return NextResponse.json(
          { error: "Your events have tickets held by other people, so this account can't be deleted automatically. Please contact support." },
          { status: 409 }
        );
      }
    }

    // Delete the auth user first; profiles.id cascades from auth.users. Deleting
    // the profile first would leave a signed-in user with no authoritative role.
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) {
      console.error("Auth delete error:", deleteError.message);
      return NextResponse.json(
        { error: "We couldn't delete your account. Please try again or contact support." },
        { status: 500 }
      );
    }

    await supabase.auth.signOut();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete account failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "We couldn't delete your account. Please try again." }, { status: 500 });
  }
}
