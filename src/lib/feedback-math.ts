// Pure helpers for the Feedback tab, shared by the server and the browser. No
// runtime imports, so tests/feedback-math.test.mjs can run this file with Node.
//
// Koda Live, Koda Studio and Koda Learn each write these records. The ratings,
// tags and field names are shared by all four repos, so change them together.
import type { Bucket } from "./history-math";

export const RATINGS = ["up", "meh", "down"] as const;
export type Rating = (typeof RATINGS)[number];
export const RATING_LABELS: Record<Rating, string> = { up: "Good", meh: "Okay", down: "Not great" };

export const APPS = ["live", "studio", "learn"] as const;
export type App = (typeof APPS)[number];
export const APP_LABELS: Record<App, string> = { live: "Koda Live", studio: "Koda Studio", learn: "Koda Learn" };

export const AUDIENCES = ["student", "facilitator"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const AUDIENCE_LABELS: Record<Audience, string> = { student: "Students", facilitator: "Facilitators" };

const TAG_LABELS: Record<string, string> = {
  fun: "Fun",
  helpful: "Helpful",
  too_easy: "Too easy",
  too_hard: "Too hard",
  confusing: "Confusing",
  broken: "Something broke",
};

export const RANGE_DAYS = { "7d": 7, "30d": 30, "90d": 90, "1y": 365 } as const;
export type FeedbackRange = keyof typeof RANGE_DAYS;
export const isFeedbackRange = (v: unknown): v is FeedbackRange => typeof v === "string" && Object.hasOwn(RANGE_DAYS, v);

/** How many people gave one combination of answers on one UTC day. */
export type CountRow = {
  day: string;
  app: App;
  audience: Audience;
  context: string;
  rating: Rating;
  tag: string | null;
  version: string;
  count: number;
};
/** A facilitator's optional comment. */
export type CommentRow = Omit<CountRow, "audience" | "count"> & { comment: string };

export type FeedbackData = {
  /** Which Firebase project was read, so an app using another one is easy to spot. */
  project: string;
  from: string;
  to: string;
  counts: CountRow[];
  comments: CommentRow[];
  /** True when there was too much to load, so the oldest answers are missing. */
  truncated: boolean;
};

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);

function readShared(d: Record<string, unknown>) {
  if (typeof d.day !== "string" || typeof d.context !== "string") return null;
  if (!oneOf(APPS, d.app) || !oneOf(RATINGS, d.rating)) return null;
  return {
    day: d.day,
    app: d.app,
    context: d.context,
    rating: d.rating,
    tag: typeof d.tag === "string" ? d.tag : null,
    version: typeof d.version === "string" ? d.version : "",
  };
}

/** Copies only the known fields, and drops a record that isn't a valid count. */
export function readCount(d: Record<string, unknown>): CountRow | null {
  const shared = readShared(d);
  if (!shared || !oneOf(AUDIENCES, d.audience)) return null;
  if (typeof d.count !== "number" || !(d.count > 0)) return null;
  return { ...shared, audience: d.audience, count: d.count };
}

export function readComment(d: Record<string, unknown>): CommentRow | null {
  const shared = readShared(d);
  return shared && typeof d.comment === "string" ? { ...shared, comment: d.comment } : null;
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/[_-]+/g, " ");

export const tagLabel = (tag: string) => TAG_LABELS[tag] ?? sentence(tag);

/** "exercise:hello-world" reads as "Hello world", "playground" as "Playground". */
export const contextLabel = (context: string) => sentence(context.slice(context.indexOf(":") + 1));

export type Totals = Record<Rating, number> & { total: number };

export function sumRatings(rows: CountRow[]): Totals {
  const t: Totals = { up: 0, meh: 0, down: 0, total: 0 };
  for (const r of rows) {
    t[r.rating] += r.count;
    t.total += r.count;
  }
  return t;
}

function groupBy(rows: CountRow[], key: (r: CountRow) => string): Map<string, CountRow[]> {
  const groups = new Map<string, CountRow[]>();
  for (const r of rows) {
    const k = key(r);
    const group = groups.get(k);
    if (group) group.push(r);
    else groups.set(k, [r]);
  }
  return groups;
}

export const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

// With fewer answers than this, one unhappy person could put a lesson at the top.
export const MIN_ANSWERS = 3;

export type FeedbackFilter = { app: App | "all"; audience: Audience | "all" };

export function filterFeedback(data: FeedbackData, { app, audience }: FeedbackFilter) {
  return {
    counts: data.counts.filter((r) => (app === "all" || r.app === app) && (audience === "all" || r.audience === audience)),
    // Only facilitators can write comments.
    comments: audience === "student" ? [] : data.comments.filter((c) => app === "all" || c.app === app),
  };
}

export function buildFeedbackView(rows: CountRow[], buckets: Bucket[]) {
  const byDay = groupBy(rows, (r) => r.day);
  const score = (t: Totals) => (t.up - t.down) / t.total;

  const tags = [...groupBy(rows.filter((r) => r.tag !== null), (r) => r.tag!)]
    .map(([tag, list]) => ({ tag, count: sumRatings(list).total }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

  const places = [...groupBy(rows, (r) => JSON.stringify([r.app, r.context])).values()].map((list) => ({
    app: list[0].app,
    context: list[0].context,
    ...sumRatings(list),
  }));

  return {
    totals: sumRatings(rows),
    trend: buckets.map((b) => ({ start: b.start, end: b.end, ...sumRatings(b.days.flatMap((d) => byDay.get(d) ?? [])) })),
    apps: APPS.map((app) => ({ app, ...sumRatings(rows.filter((r) => r.app === app)) })).filter((a) => a.total > 0),
    tags,
    lowest: places
      .filter((p) => p.total >= MIN_ANSWERS && p.up < p.total)
      .sort((a, b) => score(a) - score(b) || b.total - a.total)
      .slice(0, 8),
  };
}

const newestFirst = (a: { day: string }, b: { day: string }) => b.day.localeCompare(a.day);

/** One line per daily total. `where` keeps the raw name so it can be matched to a lesson. */
export function countsCsv(rows: CountRow[]): string[][] {
  return [
    ["date", "app", "from", "where", "rating", "reason", "version", "answers"],
    ...[...rows]
      .sort(newestFirst)
      .map((r) => [r.day, r.app, r.audience, r.context, RATING_LABELS[r.rating], r.tag ? tagLabel(r.tag) : "", r.version, String(r.count)]),
  ];
}

export function commentsCsv(rows: CommentRow[]): string[][] {
  return [
    ["date", "app", "where", "rating", "reason", "version", "comment"],
    ...[...rows]
      .sort(newestFirst)
      .map((r) => [r.day, r.app, r.context, RATING_LABELS[r.rating], r.tag ? tagLabel(r.tag) : "", r.version, r.comment]),
  ];
}
