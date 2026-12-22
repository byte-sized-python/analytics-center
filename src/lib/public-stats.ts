// Totals for the public stats endpoint and the settings that gate them.
import { unstable_cache } from "next/cache";
import { AggregateField, FieldValue, type Timestamp } from "firebase-admin/firestore";
import { db } from "./firestore";
import type { Row } from "./history-math";
import { readSwitches, type MetricSwitches, type MetricValues, type PublicMetricKey } from "./public-metrics";

/** The snapshot job expires this tag after saving, so totals follow new data. */
export const PUBLIC_STATS_TAG = "public-stats";

const settingsDoc = () => db().collection("settings").doc("publicStats");

async function computeTotals(): Promise<MetricValues> {
  const web = db().collection("webDaily");
  const [sums, countryDocs, latest, watch] = await Promise.all([
    web.aggregate({ days: AggregateField.count(), visitors: AggregateField.sum("visitors"), pageviews: AggregateField.sum("pageviews") }).get(),
    web.select("countries").get(),
    db().collection("youtubeTotals").orderBy("date", "desc").limit(1).get(),
    db().collection("youtubeDaily").aggregate({ days: AggregateField.count(), minutes: AggregateField.sum("estimatedMinutesWatched") }).get(),
  ]);

  const countries = new Set<string>();
  for (const doc of countryDocs.docs) {
    for (const row of (doc.get("countries") as Row[] | undefined) ?? []) {
      if (row.key && row.key !== "Others" && row.visitors > 0) countries.add(row.key);
    }
  }
  const { days: webDays, visitors, pageviews } = sums.data();
  const channel = latest.docs[0];
  const { days: watchDays, minutes } = watch.data();
  return {
    visitors: webDays ? visitors : null,
    pageviews: webDays ? pageviews : null,
    countries: webDays ? countries.size : null,
    youtubeSubscribers: channel ? Number(channel.get("subscriberCount")) : null,
    youtubeViews: channel ? Number(channel.get("viewCount")) : null,
    youtubeVideos: channel ? Number(channel.get("videoCount")) : null,
    youtubeWatchHours: watchDays ? Math.round(minutes / 60) : null,
  };
}

// Counting countries reads every saved day, so public traffic must not trigger
// it directly: that could use up Firestore's free daily reads.
export const getTotals = unstable_cache(computeTotals, ["public-stats-totals"], {
  tags: [PUBLIC_STATS_TAG],
  revalidate: 6 * 60 * 60,
});

export type PublicStatsSettings = { switches: MetricSwitches; updatedBy: string | null; updatedAt: number | null };

/** Never cached here, so turning a metric off isn't undone by a stale copy. */
export async function getSettings(): Promise<PublicStatsSettings> {
  const doc = await settingsDoc().get();
  return {
    switches: readSwitches(doc.get("metrics")),
    updatedBy: (doc.get("updatedBy") as string | undefined) ?? null,
    updatedAt: (doc.get("updatedAt") as Timestamp | undefined)?.toMillis() ?? null,
  };
}

/** Writes one switch only, so two people changing different metrics don't clash. */
export async function setSwitch(key: PublicMetricKey, on: boolean, updatedBy: string) {
  await settingsDoc().set({ metrics: { [key]: on }, updatedBy, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
}
