import { NextResponse } from "next/server";
import { adminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Whether an order is fulfilled. Returns nothing personal. */
export async function GET(req: Request) {
  const reference = new URL(req.url).searchParams.get("reference") ?? "";
  if (!/^[A-Z]+-[A-Za-z0-9-]{10,80}$/.test(reference)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const { data } = await adminSupabase()
    .from("transactions")
    .select("status, fulfilled_at")
    .eq("reference", reference)
    .maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(
    { status: data.status === "success" && data.fulfilled_at ? "paid" : "pending" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
