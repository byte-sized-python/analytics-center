// Copies analytics into Firestore so they outlive Vercel's 31-day Hobby window.
// Vercel's visitor ID resets daily, so visitors can't be de-duplicated across
// days: summing daily visitors equals any longer-range count Vercel would give.
// Every write is a full overwrite keyed by site + day, so re-running any
// range is safe and a missed run is repaired by the next one.
import { FieldValue } from "firebase-admin/firestore";
import { db } from "./firestore";
import { listProjects, queryVisitsAggregate, queryVisitsCount, type VercelProject, type WAAggregateRow } from "./vercel-api";
import { getDailyReport } from "./youtube-analytics-api";
import { getChannelSummary } from "./youtube-api";
import { DAY_MS, dayKey, lastCompleteDays } from "./utc-days";

// Vercel Hobby only answers queries for the latest 31 days.
export const MAX_WEB_DAYS = 31;
// Vercel rejects limit > 100. Daily traffic is far below this; `truncated` flags it if not.
const BREAKDOWN_LIMIT = 100;
const BREAKDOWNS = { countries: "country", routes: "route", referrers: "referrerHostname", devices: "deviceType" } as const;

type BreakdownRow = { key: string; visitors: number; pageviews: number };

export type SnapshotResult = {
  sites: { name: string; days: number; error?: string }[];
  youtube: { days: number; totals: boolean; error?: string };
};

function trackedNames(): string[] {
  const names = process.env.TRACKED_PROJECT_NAMES?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  if (!names.length) throw new Error("TRACKED_PROJECT_NAMES is not set; refusing to guess which sites to save");
  return names;
}

function toRows(rows: WAAggregateRow[], dim: string): BreakdownRow[] {
  return rows.map((r) => ({ key: String(r[dim] ?? ""), visitors: Number(r.visitors ?? 0), pageviews: Number(r.pageviews ?? 0) }));
}

async function snapshotWebDay(project: VercelProject, dayMs: number) {
  // visits/count treats `until` as an exclusive whole UTC day; visits/aggregate
  // includes the whole day `until` falls on, so it needs the last ms of the day.
  const since = new Date(dayMs).toISOString();
  const countUntil = new Date(dayMs + DAY_MS).toISOString();
  const aggUntil = new Date(dayMs + DAY_MS - 1).toISOString();

  const [totals, ...breakdowns] = await Promise.all([
    queryVisitsCount({ projectId: project.id, since, until: countUntil }),
    ...Object.values(BREAKDOWNS).map((by) =>
      queryVisitsAggregate({ projectId: project.id, since, until: aggUntil, by, limit: BREAKDOWN_LIMIT })
    ),
  ]);

  const doc: Record<string, unknown> = {
    siteId: project.id,
    siteName: project.name,
    date: dayKey(dayMs),
    visitors: totals.visitors,
    pageviews: totals.pageviews,
    truncated: breakdowns.some((rows) => rows.length >= BREAKDOWN_LIMIT),
    fetchedAt: FieldValue.serverTimestamp(),
  };
  Object.keys(BREAKDOWNS).forEach((field, i) => {
    doc[field] = toRows(breakdowns[i], Object.values(BREAKDOWNS)[i]);
  });
  await db().collection("webDaily").doc(`${project.id}_${dayKey(dayMs)}`).set(doc);
}

async function snapshotSite(project: VercelProject, nowMs: number, webDays: number) {
  await db().collection("sites").doc(project.id).set(
    {
      name: project.name,
      domain: project.targets?.production?.domain ?? `${project.name}.vercel.app`,
      lastSnapshotAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
  const days = lastCompleteDays(nowMs, webDays);
  // Newest first: if Vercel rejects the oldest day at the retention edge, the newer days are already saved.
  for (const day of [...days].reverse()) await snapshotWebDay(project, day);
  return { days: days.length };
}

async function snapshotYoutubeDaily(nowMs: number, youtubeDays: number) {
  const days = lastCompleteDays(nowMs, youtubeDays);
  const rows = await getDailyReport(dayKey(days[0]), dayKey(days[days.length - 1]));
  // Firestore batches cap at 500 writes.
  for (let i = 0; i < rows.length; i += 500) {
    const batch = db().batch();
    for (const row of rows.slice(i, i + 500)) {
      batch.set(db().collection("youtubeDaily").doc(row.date), { ...row, fetchedAt: FieldValue.serverTimestamp() });
    }
    await batch.commit();
  }
  return rows.length;
}

async function snapshotYoutubeTotals(nowMs: number) {
  // Lifetime totals are only ever reported "as of now", so this is the one
  // series that can't be rebuilt later.
  const channel = await getChannelSummary();
  await db().collection("youtubeTotals").doc(dayKey(nowMs)).set({
    date: dayKey(nowMs),
    channelId: channel.id,
    subscriberCount: channel.subscriberCount,
    viewCount: channel.viewCount,
    videoCount: channel.videoCount,
    fetchedAt: FieldValue.serverTimestamp(),
  });
}

async function snapshotSites(names: string[], nowMs: number, webDays: number): Promise<SnapshotResult["sites"]> {
  let byName: Map<string, VercelProject>;
  try {
    byName = new Map((await listProjects(100)).map((p) => [p.name, p]));
  } catch (err) {
    const error = `Listing Vercel projects failed: ${err instanceof Error ? err.message : String(err)}`;
    return names.map((name) => ({ name, days: 0, error }));
  }
  return Promise.all(
    names.map(async (name) => {
      const project = byName.get(name);
      if (!project) return { name, days: 0, error: "No Vercel project with this name" };
      try {
        return { name, ...(await snapshotSite(project, nowMs, webDays)) };
      } catch (err) {
        return { name, days: 0, error: err instanceof Error ? err.message : String(err) };
      }
    })
  );
}

export async function runSnapshot(opts: { webDays: number; youtubeDays: number; nowMs?: number }): Promise<SnapshotResult> {
  const nowMs = opts.nowMs ?? Date.now();
  const names = trackedNames();
  // Web and YouTube run side by side and fail independently, so a Vercel
  // outage can't cost the day's YouTube lifetime totals (unrecoverable later).
  const sitesTask = snapshotSites(names, nowMs, opts.webDays);
  // Daily stats (OAuth) and lifetime totals (API key) fail independently.
  const [daily, totals] = await Promise.allSettled([snapshotYoutubeDaily(nowMs, opts.youtubeDays), snapshotYoutubeTotals(nowMs)]);
  const sites = await sitesTask;
  const errors = [daily, totals].filter((r) => r.status === "rejected").map((r) => String((r as PromiseRejectedResult).reason?.message ?? r));
  const youtube: SnapshotResult["youtube"] = {
    days: daily.status === "fulfilled" ? daily.value : 0,
    totals: totals.status === "fulfilled",
    ...(errors.length ? { error: errors.join("; ") } : {}),
  };

  return { sites, youtube };
}
