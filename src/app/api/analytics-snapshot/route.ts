import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { MAX_WEB_DAYS, REFRESH_WEB_DAYS, runSnapshot } from "@/lib/analytics-snapshot";
import { deleteExpiredFeedback } from "@/lib/feedback-store";
import { PUBLIC_STATS_TAG } from "@/lib/public-stats";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Called daily by the Vercel schedule in vercel.json, which sends
// "Authorization: Bearer $CRON_SECRET". proxy.ts lets this path skip Auth0.
function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function intParam(req: NextRequest, name: string, fallback: number, max: number) {
  const n = Number(req.nextUrl.searchParams.get(name) ?? fallback);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, max) : fallback;
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Defaults rewrite the last few days so a missed run heals itself.
  // Backfill: ?days=31&youtubeDays=4000 (YouTube keeps full history). If Vercel's
  // hourly limit cuts it off, run it again an hour later to do what's left.
  const webDays = intParam(req, "days", REFRESH_WEB_DAYS, MAX_WEB_DAYS);
  const youtubeDays = intParam(req, "youtubeDays", 7, 5000);

  // Runs on its own, so a Vercel or YouTube outage can't keep old feedback around.
  const feedback = await deleteExpiredFeedback().then(
    (deleted) => ({ deleted, error: undefined }),
    (err) => ({ deleted: 0, error: err instanceof Error ? err.message : String(err) })
  );

  try {
    const result = await runSnapshot({ webDays, youtubeDays });
    revalidateTag(PUBLIC_STATS_TAG, { expire: 0 });
    const failed = result.sites.some((s) => s.error) || Boolean(result.youtube.error) || Boolean(feedback.error);
    // A 500 marks the run as failed in the schedule's execution history.
    return NextResponse.json({ ...result, feedback }, { status: failed ? 500 : 200 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
