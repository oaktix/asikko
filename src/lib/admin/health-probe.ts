import "server-only";
import { getSupabaseSecretKey } from "@/lib/supabase/keys";

export interface ProbeResult {
  name: string;
  state: "up" | "down" | "not_configured";
  latencyMs: number | null;
  detail?: string;
}

export interface HealthReport {
  checkedAt: string;
  services: ProbeResult[];
}

const TIMEOUT_MS = 3_000;
const CACHE_MS = 60_000;

async function probe(
  name: string,
  configured: boolean,
  request: () => Promise<Response>,
  isUp: (res: Response) => boolean = (res) => res.ok
): Promise<ProbeResult> {
  if (!configured) return { name, state: "not_configured", latencyMs: null };
  const started = Date.now();
  try {
    const res = await request();
    const latencyMs = Date.now() - started;
    return isUp(res)
      ? { name, state: "up", latencyMs }
      : { name, state: "down", latencyMs, detail: `HTTP ${res.status}` };
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return { name, state: "down", latencyMs: null, detail: timedOut ? "No reply in 3s" : "Unreachable" };
  }
}

const get = (url: string, headers: Record<string, string> = {}) =>
  fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });

async function run(): Promise<HealthReport> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const resendKey = process.env.RESEND_API_KEY ?? "";
  const vercelToken = process.env.VERCEL_API_TOKEN ?? "";
  const vercelProject = process.env.VERCEL_PROJECT_ID ?? "";
  const team = process.env.VERCEL_TEAM_ID;
  const secret = getSupabaseSecretKey();

  const services = await Promise.all([
    probe("Database", Boolean(supabaseUrl), () =>
      get(`${supabaseUrl}/rest/v1/system_configurations?select=key&limit=1`, { apikey: secret })
    ),
    probe("Sign-in", Boolean(supabaseUrl), () => get(`${supabaseUrl}/auth/v1/health`, { apikey: secret })),
    // No read-only endpoint is documented, so this only proves the gateway answers.
    probe(
      "Payments",
      Boolean(process.env.TRANSACTPAY_SECRET_KEY),
      () => get("https://payment-api-service.transactpay.ai/payment/order/verify"),
      (res) => res.status < 500
    ),
    probe(
      "Email",
      Boolean(resendKey),
      () => get("https://api.resend.com/domains", { Authorization: `Bearer ${resendKey}` }),
      // Sending-only keys may not list domains, so an auth reply still means Resend is up.
      (res) => res.status < 500
    ),
    probe("Website domains", Boolean(vercelToken && vercelProject), () =>
      get(
        `https://api.vercel.com/v9/projects/${encodeURIComponent(vercelProject)}${team ? `?teamId=${encodeURIComponent(team)}` : ""}`,
        { Authorization: `Bearer ${vercelToken}` }
      )
    ),
  ]);

  return { checkedAt: new Date().toISOString(), services };
}

let cached: { at: number; report: Promise<HealthReport> } | null = null;

/** Live service checks, reused for a minute so page refreshes don't hammer providers. */
export function getHealthReport(): Promise<HealthReport> {
  if (!cached || Date.now() - cached.at > CACHE_MS) cached = { at: Date.now(), report: run() };
  return cached.report;
}
