import { NextResponse } from "next/server";
import { findUserIdByEmail } from "@/lib/admin/users";

/**
 * Forgot-password helper: does this email belong to an ASIKKO account?
 *
 * The product spec wants honest feedback on the forgot-password screen ("if
 * found as a user, send a code"), so this returns existence directly. Abuse is
 * bounded by the same in-memory limiter pattern as ticket recovery.
 */

const hits = new Map<string, number[]>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_HITS = 10;

function allow(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_HITS) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  if (!allow(`${email}|${ip}`)) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  try {
    const uid = await findUserIdByEmail(email);
    return NextResponse.json({ exists: Boolean(uid) });
  } catch {
    // Fail closed-but-neutral: pretend it doesn't exist rather than 500-ing the
    // auth screen on a transient admin-API hiccup.
    return NextResponse.json({ exists: false });
  }
}
