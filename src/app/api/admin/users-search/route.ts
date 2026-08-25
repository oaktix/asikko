import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { buildEmailMap } from "@/lib/admin/users";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role = profile?.role || user.user_metadata?.role;
  if (role !== "admin" && role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase() ?? "";

  if (q.length < 2) {
    return NextResponse.json({ users: [] });
  }

  // profiles has NO email column — emails live in auth.users (service-role
  // only), so merge them in from the paged auth scan.
  const admin = adminSupabase();
  const [{ data: profiles, error }, emailById] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, role")
      .limit(2000),
    buildEmailMap(),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const users = ((profiles ?? []) as Array<{ id: string; full_name: string | null; role: string | null }>)
    .map((p) => ({
      id: p.id,
      full_name: p.full_name,
      role: p.role,
      email: emailById.get(p.id) ?? null,
    }))
    .filter(
      (u) =>
        (u.full_name ?? "").toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q),
    )
    .filter((u) => u.email)
    .slice(0, 10);

  return NextResponse.json({ users });
}
