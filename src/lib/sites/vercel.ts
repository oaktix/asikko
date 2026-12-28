import { sitesRootDomain } from "./domain";

/** Add <sub>.<root> to the Vercel project so it gets a certificate. */
export async function registerSubdomain(sub: string): Promise<{ ok: boolean; message?: string }> {
  const token = process.env.VERCEL_API_TOKEN;
  const project = process.env.VERCEL_PROJECT_ID;
  if (!token || !project) return { ok: false, message: "Subdomains aren't connected yet." };
  const team = process.env.VERCEL_TEAM_ID ? `?teamId=${encodeURIComponent(process.env.VERCEL_TEAM_ID)}` : "";
  const name = `${sub}.${sitesRootDomain()}`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const base = "https://api.vercel.com";
  try {
    const res = await fetch(`${base}/v10/projects/${encodeURIComponent(project)}/domains${team}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { ok: true };
    // Publishing again: the domain is already on this project.
    const existing = await fetch(`${base}/v9/projects/${encodeURIComponent(project)}/domains/${name}${team}`, { headers });
    if (existing.ok) return { ok: true };
    console.error("Vercel domain error:", name, res.status, (await res.text()).slice(0, 300));
  } catch (err) {
    console.error("Vercel domain request failed:", name, err);
  }
  return { ok: false, message: "The web address couldn't be connected. Please try publishing again." };
}
