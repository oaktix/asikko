import { NextResponse } from "next/server";

// Lightweight, unauthenticated reachability endpoint used by the PWA network
// heartbeat (HEAD ping). Always dynamic so it is never statically cached.
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ ok: true }, { status: 200 });
}

export function HEAD() {
  return new Response(null, { status: 200 });
}
