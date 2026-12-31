import "server-only";
import { isCronAuthorized } from "@/lib/cron-auth";
import { adminSupabase } from "@/lib/supabase/admin";

/** Record how each scheduled run went, so admins can see a job that fails or stops. */
export function monitored(name: string, run: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (!isCronAuthorized(req.headers.get("authorization"))) return run(req);
    const record = async (ok: boolean, detail: string) => {
      const { error } = await adminSupabase()
        .from("cron_jobs")
        .upsert({ name, last_run_at: new Date().toISOString(), ok, detail: detail.slice(0, 500) });
      if (error) console.error(`Couldn't record cron run "${name}":`, error.message);
    };
    try {
      const res = await run(req);
      await record(res.ok, await res.clone().text());
      return res;
    } catch (err) {
      await record(false, (err as Error).message);
      throw err;
    }
  };
}
