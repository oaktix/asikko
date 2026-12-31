const HOUR = 3_600_000;
/** Jobs run daily unless listed here. Matches vercel.json. */
const WEEKLY = new Set(["pulse-digest"]);

/** True when a job hasn't run for its usual gap plus a few hours. */
export const jobIsLate = (job: { name: string; last_run_at: string }, now = Date.now()) =>
  now - new Date(job.last_run_at).getTime() > (WEEKLY.has(job.name) ? 7 * 24 + 6 : 24 + 6) * HOUR;
