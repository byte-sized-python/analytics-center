// Reads the snapshots that analytics-snapshot.ts writes. Nothing here calls
// Vercel or YouTube, so history works past Vercel's 31-day window.
//
// Every query is a range over document IDs, which are day keys (prefixed by
// site for webDaily). That avoids needing a composite siteId + date index.
import { FieldPath } from "firebase-admin/firestore";
import { db } from "./firestore";
import type { Row } from "./history-math";
import type { AnalyticsRow } from "./youtube-analytics-api";

export type SavedSite = { id: string; name: string; domain: string };
export type WebDay = {
  date: string;
  visitors: number;
  pageviews: number;
  truncated?: boolean;
  countries?: Row[];
  routes?: Row[];
  referrers?: Row[];
  devices?: Row[];
};
export type YoutubeTotal = { date: string; subscriberCount: number; viewCount: number; videoCount: number };

async function readRange<T>(collection: string, prefix: string, from: string, to: string): Promise<T[]> {
  const snap = await db()
    .collection(collection)
    .orderBy(FieldPath.documentId())
    .startAt(`${prefix}${from}`)
    .endAt(`${prefix}${to}`)
    .get();
  return snap.docs.map((d) => d.data() as T);
}

async function firstDay(collection: string, prefix = ""): Promise<string | null> {
  const snap = await db()
    .collection(collection)
    .orderBy(FieldPath.documentId())
    .startAt(`${prefix}0000-00-00`)
    .endAt(`${prefix}9999-99-99`)
    .limit(1)
    .get();
  return snap.empty ? null : String(snap.docs[0].get("date"));
}

/** Sites with saved data, including any that have since left Vercel. */
export async function listSavedSites(): Promise<SavedSite[]> {
  const snap = await db().collection("sites").get();
  return snap.docs
    .map((d) => ({ id: d.id, name: String(d.get("name") ?? d.id), domain: String(d.get("domain") ?? "") }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const firstWebDay = (siteId: string) => firstDay("webDaily", `${siteId}_`);
export const readWebDays = (siteId: string, from: string, to: string) => readRange<WebDay>("webDaily", `${siteId}_`, from, to);

/** Daily stats and lifetime totals are saved independently, so either can start first. */
export async function firstYoutubeDay(): Promise<string | null> {
  const firsts = await Promise.all([firstDay("youtubeDaily"), firstDay("youtubeTotals")]);
  return firsts.filter((d): d is string => d !== null).sort()[0] ?? null;
}
export const readYoutubeDays = (from: string, to: string) => readRange<AnalyticsRow>("youtubeDaily", "", from, to);
export const readYoutubeTotals = (from: string, to: string) => readRange<YoutubeTotal>("youtubeTotals", "", from, to);
