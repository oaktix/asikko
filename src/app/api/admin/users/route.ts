/** Super-admin: list all platform users with their auth emails. */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUsersWithEmails } from "@/lib/admin/users";

async function isSuperAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  return profile?.role === "super_admin"; // authoritative server-side role only
}

export async function GET() {
  if (!(await isSuperAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const users = await getUsersWithEmails();
  return NextResponse.json({ users });
}
