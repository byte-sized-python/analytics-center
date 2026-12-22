import { NextRequest, NextResponse } from "next/server";
import { auth0, isAllowedEmail } from "@/lib/auth0";
import { isMetricKey, type MetricValues, type PublicMetricKey } from "@/lib/public-metrics";
import { getSettings, getTotals, setSwitch, type PublicStatsSettings } from "@/lib/public-stats";

export const dynamic = "force-dynamic";

export type SwitchSaved = { metric: PublicMetricKey; on: boolean; updatedBy: string; updatedAt: number };
export type PublicStatsAdmin = PublicStatsSettings & { totals: MetricValues | null };

// proxy.ts already requires a signed-in @bytesizedpython.org user for this path.
export async function GET() {
  try {
    const [settings, totals] = await Promise.all([
      getSettings(),
      // The switches must stay usable even when the value previews can't load.
      getTotals().catch((err) => {
        console.error("Totals preview failed", err);
        return null;
      }),
    ]);
    return NextResponse.json({ ...settings, totals } satisfies PublicStatsAdmin);
  } catch (err) {
    console.error("Settings read failed", err);
    return NextResponse.json({ error: "Couldn't read settings from Firebase." }, { status: 502 });
  }
}

/** Body: { "metric": "visitors", "on": true } */
export async function PATCH(req: NextRequest) {
  // Checked again here because this decides what goes public, and to record who changed it.
  const session = await auth0.getSession();
  if (!session || !isAllowedEmail(session.user.email, session.user.email_verified)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  if (!isMetricKey(body?.metric) || typeof body.on !== "boolean") {
    return NextResponse.json({ error: "Expected a known metric and on: true or false" }, { status: 400 });
  }
  try {
    await setSwitch(body.metric, body.on, session.user.email!);
    // Confirms this write only. Reading settings back could fail and make a saved change look unsaved.
    return NextResponse.json({ metric: body.metric, on: body.on, updatedBy: session.user.email!, updatedAt: Date.now() } satisfies SwitchSaved);
  } catch (err) {
    console.error("Settings write failed", err);
    return NextResponse.json({ error: "Couldn't save to Firebase." }, { status: 502 });
  }
}
