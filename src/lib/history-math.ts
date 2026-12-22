// Pure helpers for the History tab. No runtime imports, so
// tests/history-math.test.mjs can run this file directly with Node.
// Days are "YYYY-MM-DD" UTC keys, the same keys the snapshot job writes.

const DAY = 24 * 60 * 60 * 1000;

export type Grain = "day" | "week" | "month";
export type Bucket = { start: string; end: string; days: string[] };
export type Row = { key: string; visitors: number; pageviews: number };
export type Point = { x: number; y: number };

const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** True only for real calendar days: rejects "2026-02-30" as well as junk. */
export function isDay(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const ms = toMs(s);
  return !Number.isNaN(ms) && toDay(ms) === s;
}

export function addDays(day: string, n: number): string {
  return toDay(toMs(day) + n * DAY);
}

/** Every day from `from` to `to`, both included. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let ms = toMs(from); ms <= toMs(to); ms += DAY) out.push(toDay(ms));
  return out;
}

export function pickGrain(dayCount: number): Grain {
  if (dayCount <= 92) return "day";
  return dayCount <= 730 ? "week" : "month";
}

/**
 * Groups consecutive days. Weeks are 7-day blocks counted back from the last
 * day, so the newest point is always a full week and never looks like a crash.
 * The first week, and the first and last month, can cover fewer days.
 */
export function toBuckets(days: string[], grain: Grain): Bucket[] {
  const buckets: Bucket[] = [];
  let lastId = "";
  days.forEach((day, i) => {
    const id = grain === "day" ? day : grain === "week" ? String(Math.floor((days.length - 1 - i) / 7)) : day.slice(0, 7);
    if (id !== lastId) buckets.push({ start: day, end: day, days: [] });
    lastId = id;
    const bucket = buckets[buckets.length - 1];
    bucket.end = day;
    bucket.days.push(day);
  });
  return buckets;
}

/** Sums each day's breakdown rows by key, largest first by `by`. */
export function mergeRows(lists: (Row[] | undefined)[], by: "visitors" | "pageviews" = "visitors"): Row[] {
  const totals = new Map<string, Row>();
  for (const list of lists) {
    for (const r of list ?? []) {
      const t = totals.get(r.key) ?? { key: r.key, visitors: 0, pageviews: 0 };
      t.visitors += r.visitors;
      t.pageviews += r.pageviews;
      totals.set(r.key, t);
    }
  }
  return [...totals.values()].sort((a, b) => b[by] - a[by]);
}

/**
 * Line and area paths that break wherever a value is null, so days nobody
 * saved read as a gap instead of as zero traffic.
 */
export function gapPath(vals: (number | null)[], max: number, W: number, H: number, padTop: number, padBot: number) {
  const usable = H - padTop - padBot;
  const step = vals.length > 1 ? W / (vals.length - 1) : 0;
  const points: (Point | null)[] = vals.map((v, i) =>
    v === null ? null : { x: +(i * step).toFixed(1), y: +(H - padBot - (v / (max || 1)) * usable).toFixed(1) }
  );

  const segments: Point[][] = [];
  points.forEach((p, i) => {
    if (!p) return;
    if (i === 0 || !points[i - 1]) segments.push([]);
    segments[segments.length - 1].push(p);
  });

  // A lone point needs a tiny stroke, or its round cap never gets painted.
  const draw = (seg: Point[]) => {
    const pts = seg.length > 1 ? seg : [seg[0], { x: seg[0].x + 0.1, y: seg[0].y }];
    return "M " + pts.map((p) => `${p.x} ${p.y}`).join(" L ");
  };
  return {
    line: segments.map(draw).join(" "),
    area: segments
      .filter((s) => s.length > 1)
      .map((s) => `${draw(s)} L ${s[s.length - 1].x} ${H} L ${s[0].x} ${H} Z`)
      .join(" "),
    points,
  };
}
