// Which totals the public stats endpoint may share. Pure and import-free, so
// the Settings tab can use it in the browser and tests can run it with Node.

export const PUBLIC_METRICS = [
  { key: "visitors", label: "Website visitors", detail: "All sites added together. Someone who comes back on another day counts again." },
  { key: "pageviews", label: "Page views", detail: "All sites added together." },
  { key: "countries", label: "Countries reached", detail: "How many countries, not which ones." },
  { key: "youtubeSubscribers", label: "YouTube subscribers", detail: "Latest saved total." },
  { key: "youtubeViews", label: "YouTube views", detail: "Latest saved lifetime total." },
  { key: "youtubeVideos", label: "YouTube videos", detail: "Latest saved total." },
  { key: "youtubeWatchHours", label: "YouTube watch hours", detail: "Added up from the days saved in Firebase." },
] as const;

export type PublicMetricKey = (typeof PUBLIC_METRICS)[number]["key"];
/** null means nothing has been saved for that metric yet. */
export type MetricValues = Record<PublicMetricKey, number | null>;
export type MetricSwitches = Record<PublicMetricKey, boolean>;

export function isMetricKey(key: unknown): key is PublicMetricKey {
  return PUBLIC_METRICS.some((m) => m.key === key);
}

/** Anything other than a stored `true` is off, so new or damaged settings share nothing. */
export function readSwitches(stored: unknown): MetricSwitches {
  const from = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  return Object.fromEntries(PUBLIC_METRICS.map((m) => [m.key, from[m.key] === true])) as MetricSwitches;
}

/** Only metrics that are on and have a value; the rest are absent, not null. */
export function pickPublic(values: MetricValues, on: MetricSwitches): Partial<Record<PublicMetricKey, number>> {
  const out: Partial<Record<PublicMetricKey, number>> = {};
  for (const { key } of PUBLIC_METRICS) {
    const value = values[key];
    if (on[key] && value !== null) out[key] = value;
  }
  return out;
}
