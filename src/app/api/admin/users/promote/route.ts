/** Super-admin: assign a role to a user identified by their account email. */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { findUserIdByEmail } from "@/lib/admin/users";

const ROLES = ["user", "vendor", "admin", "super_admin"];

async function isSuperAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return profile?.role === "super_admin";
}

export async function POST(req: Request) {
  if (!(await isSuperAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { email, role } = await req.json();
  if (!email || typeof email !== "string" || !ROLES.includes(role)) {
    return NextResponse.json({ error: "Provide a valid email and role." }, { status: 400 });
  }

  const userId = await findUserIdByEmail(email);
  if (!userId) {
    return NextResponse.json(
      { error: "No account found with that email. The user must sign up before they can be promoted." },
      { status: 404 },
    );
  }

  const admin = adminSupabase();
  const { error } = await admin.from("profiles").update({ role }).eq("id", userId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
