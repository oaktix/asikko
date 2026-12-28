/** Subdomain rules, shared by middleware, the API and the editor. */
export const sitesRootDomain = () => (process.env.NEXT_PUBLIC_SITES_ROOT_DOMAIN || "asikko.com").toLowerCase();

const RESERVED = new Set(
  ("www api app admin mail email smtp imap pop ftp ns1 ns2 ns3 cpanel webmail autodiscover autoconfig " +
    "dashboard organizer organiser vendor staff scan pay checkout embed gift sites site cdn static assets img images media " +
    "blog help support docs status dev test staging preview beta login signup auth account billing asikko official security").split(" "),
);

export function subdomainProblem(value: string): string | null {
  if (!/^[a-z0-9]([a-z0-9-]{1,48}[a-z0-9])$/.test(value)) return "Use 3 to 50 letters, numbers or hyphens.";
  if (value.includes("--")) return "Don't use two hyphens in a row.";
  if (RESERVED.has(value)) return "That address is reserved. Try another.";
  return null;
}

/** "my-event.asikko.com" to "my-event"; null for the main site. */
export function subdomainFromHost(host: string | null): string | null {
  const name = (host ?? "").toLowerCase().split(":")[0];
  const root = "." + sitesRootDomain();
  if (!name.endsWith(root)) return null;
  const sub = name.slice(0, -root.length);
  return subdomainProblem(sub) ? null : sub;
}
