// Pure UTC calendar-day helpers for the analytics snapshot job. No imports, so
// tests/utc-days.test.mjs can run this file directly with Node.

const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" for the UTC day containing `ms`. */
export function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Midnight UTC of the day containing `ms`. */
export function startOfDay(ms: number): number {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

/** Start (ms) of each of the `n` complete UTC days before `nowMs`, oldest first. */
export function lastCompleteDays(nowMs: number, n: number): number[] {
  const today = startOfDay(nowMs);
  return Array.from({ length: n }, (_, i) => today - (n - i) * DAY_MS);
}

/**
 * Which days a run still has to fetch, newest first. The newest `refresh` days
 * are always fetched again; older ones only if they aren't saved yet, so a long
 * backfill that gets cut off carries on where it stopped.
 */
export function daysToFetch(days: number[], saved: ReadonlySet<string>, refresh: number): number[] {
  const newestFirst = [...days].sort((a, b) => b - a);
  return newestFirst.filter((day, i) => i < refresh || !saved.has(dayKey(day)));
}

export { DAY_MS };
