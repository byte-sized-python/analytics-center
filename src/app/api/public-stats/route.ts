import { NextRequest, NextResponse } from "next/server";
import { pickPublic } from "@/lib/public-metrics";
import { getSettings, getTotals } from "@/lib/public-stats";

export const dynamic = "force-dynamic";

// PUBLIC: proxy.ts lets this path skip Auth0. It returns only the totals
// switched on in the Settings tab, and everything is off by default.
const CORS = { "access-control-allow-origin": "*" };

export async function GET(req: NextRequest) {
  // Each distinct query string would be its own CDN entry and get past the cache.
  if (req.nextUrl.search) {
    return NextResponse.json({ error: "This endpoint takes no parameters" }, { status: 400, headers: CORS });
  }
  try {
    const { switches } = await getSettings();
    const anyOn = Object.values(switches).some(Boolean);
    const metrics = anyOn ? pickPublic(await getTotals(), switches) : {};
    // One minute, with no stale-while-revalidate, bounds how long a metric outlives being turned off.
    return NextResponse.json({ metrics }, { headers: { ...CORS, "cache-control": "public, max-age=0, s-maxage=60" } });
  } catch (err) {
    console.error("Public stats read failed", err);
    return NextResponse.json({ error: "Stats are unavailable right now" }, { status: 503, headers: { ...CORS, "cache-control": "no-store" } });
  }
}
