import { sitesRootDomain } from "./domain";

const BASE = "https://api.vercel.com";

/** Call the Vercel project API. null when the token or project isn't set. */
async function projectApi(version: string, path: string, init: RequestInit = {}): Promise<Response | null> {
  const token = process.env.VERCEL_API_TOKEN;
  const project = process.env.VERCEL_PROJECT_ID;
  if (!token || !project) return null;
  const url = new URL(`${BASE}/${version}/projects/${encodeURIComponent(project)}/domains${path}`);
  if (process.env.VERCEL_TEAM_ID) url.searchParams.set("teamId", process.env.VERCEL_TEAM_ID);
  return fetch(url, {
    ...init,
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
}

/** Add <sub>.<root> to the Vercel project so it gets a certificate. */
export async function registerSubdomain(sub: string): Promise<{ ok: boolean; message?: string }> {
  const name = `${sub}.${sitesRootDomain()}`;
  try {
    const res = await projectApi("v10", "", { method: "POST", body: JSON.stringify({ name }) });
    if (!res) return { ok: false, message: "Subdomains aren't connected yet." };
    if (res.ok) return { ok: true };
    // Publishing again: the domain is already on this project.
    if ((await projectApi("v9", `/${name}`))?.ok) return { ok: true };
    console.error("Vercel domain error:", name, res.status, (await res.text()).slice(0, 300));
  } catch (err) {
    console.error("Vercel domain request failed:", name, err);
  }
  return { ok: false, message: "The web address couldn't be connected. Please try publishing again." };
}

/** Free the domain slot. True when it's gone, including when it was never there. */
export async function releaseSubdomain(sub: string): Promise<boolean> {
  const name = `${sub}.${sitesRootDomain()}`;
  try {
    const res = await projectApi("v9", `/${name}`, { method: "DELETE" });
    if (res && (res.ok || res.status === 404)) return true;
    console.error("Vercel domain release failed:", name, res?.status);
  } catch (err) {
    console.error("Vercel domain release failed:", name, err);
  }
  return false;
}

/** Domains currently on the project, or null when that can't be checked. */
export async function countProjectDomains(): Promise<number | null> {
  try {
    let total = 0;
    let until = "";
    for (let page = 0; page < 20; page++) {
      const res = await projectApi("v9", `?limit=100${until}`);
      if (!res?.ok) return null;
      const body = (await res.json()) as { domains?: unknown[]; pagination?: { next?: number | null } };
      total += body.domains?.length ?? 0;
      if (!body.pagination?.next) return total;
      until = `&until=${body.pagination.next}`;
    }
    return total;
  } catch (err) {
    console.error("Vercel domain count failed:", err);
    return null;
  }
}
