import { fmtDur, fmtK, fmtNum } from "./chart-math";
import { countryName } from "./country-map";
import { addDays, daysBetween, gapPath, mergeRows, pickGrain, toBuckets, type Bucket, type Grain, type Row } from "./history-math";
import {
  firstWebDay,
  firstYoutubeDay,
  listSavedSites,
  readWebDays,
  readYoutubeDays,
  readYoutubeTotals,
  type SavedSite,
  type WebDay,
} from "./history-store";
import { dayKey } from "./utc-days";

const PRESET_DAYS = { "30d": 30, "90d": 90, "1y": 365 } as const;
export type HistoryPreset = keyof typeof PRESET_DAYS | "all";
export const HISTORY_PRESETS: HistoryPreset[] = ["30d", "90d", "1y", "all"];
export type HistoryRange = { preset: HistoryPreset } | { from: string; to: string };

export const ALL_SITES = "all";
export const YOUTUBE = "youtube";

const CHART = { w: 1000, h: 240, padTop: 12, padBot: 10 };

type Series = { key: string; name: string; unit: string; color: string; areaFill: string; values: (number | null)[] };

function fmtDay(day: string, withYear = false) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });
}

function bucketLabel(b: Bucket) {
  return b.start === b.end ? fmtDay(b.start, true) : `${fmtDay(b.start)} to ${fmtDay(b.end, true)}`;
}

/** `savedIn` counts the days in a bucket that have data, to flag partial buckets. */
function buildChart(buckets: Bucket[], series: Series[], savedIn: (b: Bucket) => number) {
  const max = Math.max(1, ...series.flatMap((s) => s.values.map((v) => v ?? 0))) * 1.08;
  const multiYear = buckets[0].start.slice(0, 4) !== buckets[buckets.length - 1].end.slice(0, 4);
  const labelCount = Math.min(buckets.length, 6);
  const labelAt = Array.from({ length: labelCount }, (_, i) =>
    labelCount > 1 ? Math.round((i * (buckets.length - 1)) / (labelCount - 1)) : 0
  );
  return {
    width: CHART.w,
    height: CHART.h,
    grid: [1, 0.75, 0.5, 0.25, 0].map((f, i) => ({
      label: fmtK(max * f),
      y: +(CHART.padTop + (i / 4) * (CHART.h - CHART.padTop - CHART.padBot)).toFixed(1),
    })),
    xlabels: labelAt.map((i) => fmtDay(buckets[i].start, multiYear)),
    series: series.map(({ key, name, color, areaFill, values }) => ({
      key,
      name,
      color,
      areaFill,
      ...gapPath(values, max, CHART.w, CHART.h, CHART.padTop, CHART.padBot),
    })),
    rows: buckets.map((b, i) => {
      const saved = savedIn(b);
      const values = series.flatMap((s) => {
        const v = s.values[i];
        return v === null ? [] : [{ key: s.key, text: `${fmtNum(v)} ${s.unit}`, color: s.color }];
      });
      if (saved < b.days.length) {
        const text = saved === 0 ? "Nothing saved" : `${saved} of ${b.days.length} days saved`;
        values.push({ key: "coverage", text, color: "var(--slate-400)" });
      }
      return { label: bucketLabel(b), values };
    }),
  };
}

export type HistoryChart = ReturnType<typeof buildChart>;

function sumIn<T>(buckets: Bucket[], byDay: Map<string, T>, pick: (t: T) => number): (number | null)[] {
  return buckets.map((b) => {
    const found = b.days.map((d) => byDay.get(d)).filter((t) => t !== undefined);
    return found.length ? found.reduce((a, t) => a + pick(t), 0) : null;
  });
}

type Kpi = { label: string; value: string; delta: number | null };

function pctChange(curr: number, prev: number | null) {
  return prev === null || prev === 0 ? null : ((curr - prev) / prev) * 100;
}

function toList(lists: (Row[] | undefined)[], by: "visitors" | "pageviews", label: (key: string) => string, limit = Infinity) {
  // Different raw keys can share a label (Vercel reports the home page as both "" and "/"), so merge again by label.
  const rows = mergeRows([mergeRows(lists).map((r) => ({ ...r, key: r.key === "Others" ? "Other" : label(r.key) }))], by);
  const total = rows.reduce((a, r) => a + r[by], 0) || 1;
  const max = Math.max(1, rows[0]?.[by] ?? 0);
  return rows.slice(0, limit).map((r) => ({
    label: r.key,
    valueFmt: fmtNum(r[by]),
    share: Math.round((r[by] / total) * 100),
    pctW: `${Math.round((r[by] / max) * 100)}%`,
  }));
}

/** The window to show, or null when nothing has been saved by then. */
function resolveWindow(range: HistoryRange, firstSaved: string | null, lastDay: string) {
  if (!firstSaved || firstSaved > lastDay) return null;
  if ("from" in range) {
    const to = range.to > lastDay ? lastDay : range.to;
    const from = range.from < firstSaved ? firstSaved : range.from;
    return from <= to ? { from, to } : null;
  }
  if (range.preset === "all") return { from: firstSaved, to: lastDay };
  const from = addDays(lastDay, 1 - PRESET_DAYS[range.preset]);
  return { from: from < firstSaved ? firstSaved : from, to: lastDay };
}

async function webHistory(sites: SavedSite[], days: string[], buckets: Bucket[]) {
  const from = days[0];
  const to = days[days.length - 1];
  const prevFrom = addDays(from, -days.length);
  // One read per site covers this window and the equal-length one before it.
  const perSite = await Promise.all(sites.map(async (site) => ({ site, docs: await readWebDays(site.id, prevFrom, to) })));

  const byDay = new Map<string, WebDay[]>();
  for (const { docs } of perSite) for (const d of docs) byDay.set(d.date, [...(byDay.get(d.date) ?? []), d]);
  const current = perSite.flatMap(({ docs }) => docs.filter((d) => d.date >= from));
  const previous = perSite.flatMap(({ docs }) => docs.filter((d) => d.date < from));

  // Only compare like with like: both windows need every site on every day.
  const full = sites.length * days.length;
  const comparable = current.length === full && previous.length === full;
  const total = (docs: WebDay[], key: "visitors" | "pageviews") => docs.reduce((a, d) => a + d[key], 0);
  const visitors = total(current, "visitors");
  const pageviews = total(current, "pageviews");
  const prevVisitors = comparable ? total(previous, "visitors") : null;
  const prevPageviews = comparable ? total(previous, "pageviews") : null;

  const savedDays = days.filter((d) => byDay.has(d));
  const daySum = (key: "visitors" | "pageviews") => (docs: WebDay[]) => total(docs, key);
  const best = savedDays.reduce<{ day: string; n: number } | null>((top, day) => {
    const n = total(byDay.get(day)!, "visitors");
    return !top || n > top.n ? { day, n } : top;
  }, null);

  const kpis: Kpi[] = [
    { label: "Visitors", value: fmtNum(visitors), delta: pctChange(visitors, prevVisitors) },
    { label: "Page views", value: fmtNum(pageviews), delta: pctChange(pageviews, prevPageviews) },
    { label: "Visitors per day", value: savedDays.length ? fmtNum(visitors / savedDays.length) : "0", delta: null },
    { label: best ? `Best day (${fmtDay(best.day, true)})` : "Best day", value: best ? fmtNum(best.n) : "0", delta: null },
  ];

  const siteTotals = perSite
    .map(({ site, docs }) => {
      const mine = docs.filter((d) => d.date >= from);
      return { name: site.name, visitors: total(mine, "visitors"), saved: mine.length };
    })
    .sort((a, b) => b.visitors - a.visitors);
  const siteMax = Math.max(1, ...siteTotals.map((s) => s.visitors));

  const countries = toList(current.map((d) => d.countries), "visitors", (k) => (k ? countryName(k) : "Unknown"));
  // Every country is listed, so the neighboring lists grow to match and the cards stay even.
  const rows = Math.max(8, countries.length);

  return {
    savedDays: savedDays.length,
    kpis,
    charts: [
      {
        title: "Traffic over time",
        ...buildChart(
          buckets,
          [
            { key: "pageviews", name: "Page views", unit: "page views", color: "var(--bsp-yellow-2)", areaFill: "var(--bsp-yellow-20)", values: sumIn(buckets, byDay, daySum("pageviews")) },
            { key: "visitors", name: "Visitors", unit: "visitors", color: "var(--bsp-blue)", areaFill: "var(--bsp-blue-100)", values: sumIn(buckets, byDay, daySum("visitors")) },
          ],
          (b) => b.days.filter((d) => byDay.has(d)).length
        ),
      },
    ],
    lists: [
      { title: "Top pages", unit: "Page views", items: toList(current.map((d) => d.routes), "pageviews", (k) => k || "/", rows) },
      { title: "Countries", unit: "Visitors", items: countries },
      { title: "Referrers", unit: "Visitors", items: toList(current.map((d) => d.referrers), "visitors", (k) => k || "Direct", rows) },
      { title: "Devices", unit: "Visitors", items: toList(current.map((d) => d.devices), "visitors", (k) => (k ? k[0].toUpperCase() + k.slice(1) : "Unknown")) },
    ],
    siteTotals:
      sites.length > 1
        ? siteTotals.map((s) => ({
            name: s.name,
            valueFmt: fmtNum(s.visitors),
            pctW: `${Math.round((s.visitors / siteMax) * 100)}%`,
            saved: s.saved,
          }))
        : [],
    truncated: current.some((d) => d.truncated),
    csv: [
      ["date", "site", "visitors", "pageviews"],
      ...perSite.flatMap(({ site, docs }) =>
        docs.filter((d) => d.date >= from).map((d) => [d.date, site.name, String(d.visitors), String(d.pageviews)])
      ),
    ],
  };
}

async function youtubeHistory(days: string[], buckets: Bucket[]) {
  const from = days[0];
  const to = days[days.length - 1];
  const [rows, totals] = await Promise.all([readYoutubeDays(addDays(from, -days.length), to), readYoutubeTotals(from, to)]);
  const byDay = new Map(rows.map((r) => [r.date, r]));
  const totalByDay = new Map(totals.map((t) => [t.date, t]));
  const current = rows.filter((r) => r.date >= from);
  const previous = rows.filter((r) => r.date < from);
  const comparable = current.length === days.length && previous.length === days.length;

  const sum = (list: typeof rows, pick: (r: (typeof rows)[number]) => number) => list.reduce((a, r) => a + pick(r), 0);
  const views = sum(current, (r) => r.views);
  const minutes = sum(current, (r) => r.estimatedMinutesWatched);
  const net = sum(current, (r) => r.subscribersGained - r.subscribersLost);

  // With only lifetime totals saved, zeros here would read as "no views".
  const hasDaily = current.length > 0;
  const charts = !hasDaily ? [] : [
    {
      title: "Views over time",
      ...buildChart(
        buckets,
        [{ key: "views", name: "Views", unit: "views", color: "var(--bsp-coral)", areaFill: "rgba(247,93,93,0.12)", values: sumIn(buckets, byDay, (r) => r.views) }],
        (b) => b.days.filter((d) => byDay.has(d)).length
      ),
    },
  ];
  if (totals.length) {
    // Lifetime totals are a level, not a flow: take the last reading in each bucket.
    const latest = buckets.map((b) => b.days.flatMap((d) => totalByDay.get(d) ?? []).at(-1)?.subscriberCount ?? null);
    charts.push({
      title: "Total subscribers",
      ...buildChart(
        buckets,
        [{ key: "subscribers", name: "Subscribers", unit: "subscribers", color: "var(--bsp-blue)", areaFill: "var(--bsp-blue-100)", values: latest }],
        (b) => (b.days.some((d) => totalByDay.has(d)) ? b.days.length : 0)
      ),
    });
  }

  const kpis: Kpi[] = [
    { label: "Views", value: fmtNum(views), delta: comparable ? pctChange(views, sum(previous, (r) => r.views)) : null },
    { label: "Watch time", value: `${fmtNum(minutes / 60)}h`, delta: comparable ? pctChange(minutes, sum(previous, (r) => r.estimatedMinutesWatched)) : null },
    { label: "Avg view duration", value: fmtDur(views ? (minutes * 60) / views : 0), delta: null },
    { label: "Net subscribers", value: `${net > 0 ? "+" : ""}${fmtNum(net)}`, delta: null },
  ];

  return {
    savedDays: days.filter((d) => byDay.has(d) || totalByDay.has(d)).length,
    kpis: hasDaily ? kpis : [],
    charts,
    lists: [],
    siteTotals: [],
    truncated: false,
    csv: [
      ["date", "views", "minutes_watched", "subscribers_gained", "subscribers_lost", "total_subscribers"],
      ...days.flatMap((date) => {
        const r = byDay.get(date);
        const total = totalByDay.get(date);
        if (!r && !total) return [];
        return [[date, r?.views, r?.estimatedMinutesWatched, r?.subscribersGained, r?.subscribersLost, total?.subscriberCount].map((v) => String(v ?? ""))];
      }),
    ],
  };
}

/** Returns null when `source` isn't "all", "youtube" or a saved site's ID. */
export async function computeHistoryView(source: string, range: HistoryRange, nowMs = Date.now()) {
  const sites = await listSavedSites();
  const isYoutube = source === YOUTUBE;
  const chosen = source === ALL_SITES ? sites : sites.filter((s) => s.id === source);
  if (!isYoutube && source !== ALL_SITES && !chosen.length) return null;

  // Today isn't saved until it's over, so history ends on the last full UTC day.
  const lastDay = addDays(dayKey(nowMs), -1);
  const firsts = isYoutube ? [await firstYoutubeDay()] : await Promise.all(chosen.map((s) => firstWebDay(s.id)));
  const firstSaved = firsts.filter((d): d is string => d !== null).sort()[0] ?? null;
  const base = { sites, source, firstSaved, lastDay };

  const window = resolveWindow(range, firstSaved, lastDay);
  if (!window) return { ...base, data: null };

  const days = daysBetween(window.from, window.to);
  const grain: Grain = pickGrain(days.length);
  const buckets = toBuckets(days, grain);
  const body = isYoutube ? await youtubeHistory(days, buckets) : await webHistory(chosen, days, buckets);
  return {
    ...base,
    data: {
      ...window,
      windowLabel: window.from === window.to ? fmtDay(window.from, true) : `${fmtDay(window.from, true)} to ${fmtDay(window.to, true)}`,
      totalDays: days.length,
      grain,
      ...body,
    },
  };
}

export type HistoryViewModel = NonNullable<Awaited<ReturnType<typeof computeHistoryView>>>;
