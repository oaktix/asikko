/** Admin: cancel a FlexPay plan. Releases any held funds to the organizer. */
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { expirePlan } from "@/lib/flexpay/engine";

async function requireAdmin() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = profile?.role; // authoritative server-side role only (never client-settable metadata)
  return role === "admin" || role === "super_admin" ? user : null;
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

    const { plan_id } = await req.json();
    if (!plan_id) return NextResponse.json({ error: "Missing plan_id" }, { status: 400 });

    const svc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, getSupabaseSecretKey());
    const res = await expirePlan(plan_id, svc);
    if (res.alreadyTerminal) {
      return NextResponse.json({ error: "This plan is already completed or cancelled." }, { status: 400 });
    }
    return NextResponse.json({ success: true, releasedToOrganizer: res.releasedAmount });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || "Internal Server Error" }, { status: 500 });
  }
}
