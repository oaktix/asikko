import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";

/** Clear a payment an admin has refunded or sorted out by hand. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin" && profile?.role !== "super_admin") {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }
  const { id } = await req.json().catch(() => ({}));
  const { data, error } = await adminSupabase()
    .from("payment_webhook_events")
    .update({ status: "resolved", updated_at: new Date().toISOString() })
    .eq("id", String(id ?? ""))
    .eq("status", "needs_review")
    .select("id");
  if (error) {
    console.error("Payment event update failed:", error.message);
    return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500 });
  }
  if (!data.length) return NextResponse.json({ error: "This payment was already cleared." }, { status: 409 });
  return NextResponse.json({ success: true });
}
