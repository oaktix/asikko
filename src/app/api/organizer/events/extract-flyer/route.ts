import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { extractFlyer, FlyerError } from "@/lib/ai/flyer";

export const maxDuration = 60;

const DAILY_LIMIT = 20;
const MAX_BYTES = 4 * 1024 * 1024;

/** Real image type from its first bytes; the browser's claim isn't trusted. */
function sniffImage(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Read a flyer and return suggested event details. Saves nothing. */
export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });

    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (!["vendor", "admin", "super_admin"].includes(profile?.role ?? "")) {
      return NextResponse.json({ error: "Only organizers can import flyers." }, { status: 403 });
    }

    const file = (await req.formData()).get("flyer");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Choose a flyer image." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "That image is too large." }, { status: 413 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const mime = sniffImage(buffer);
    if (!mime) return NextResponse.json({ error: "Use a JPG, PNG or WEBP image." }, { status: 400 });

    const { data: allowed, error } = await adminSupabase().rpc("consume_ai_quota", {
      p_user_id: user.id,
      p_kind: "flyer",
      p_limit: DAILY_LIMIT,
    });
    if (error) throw new Error(error.message);
    if (!allowed) {
      return NextResponse.json({ error: `You can import ${DAILY_LIMIT} flyers a day. Try again tomorrow.` }, { status: 429 });
    }

    const details = await extractFlyer({ mediaType: mime, base64: buffer.toString("base64") });
    return NextResponse.json({ details });
  } catch (err) {
    if (err instanceof FlyerError) return NextResponse.json({ error: err.message }, { status: 502 });
    console.error("Flyer import failed:", err);
    return NextResponse.json({ error: "We couldn't read that flyer. Please try again." }, { status: 500 });
  }
}
