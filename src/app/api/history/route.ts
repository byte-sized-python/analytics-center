import { NextRequest, NextResponse } from "next/server";
import { isDay } from "@/lib/history-math";
import { ALL_SITES, HISTORY_PRESETS, computeHistoryView, type HistoryPreset, type HistoryRange } from "@/lib/history-view";

export const dynamic = "force-dynamic";

// Saved snapshots from Firestore, for the History tab. proxy.ts requires a
// signed-in @bytesizedpython.org user, like the other dashboard routes.
//   ?source=all|youtube|<siteId>  &range=30d|90d|1y|all  or  &from=YYYY-MM-DD&to=YYYY-MM-DD
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const from = params.get("from");
  const to = params.get("to");

  let range: HistoryRange;
  if (from !== null || to !== null) {
    if (!isDay(from) || !isDay(to) || from > to) {
      return NextResponse.json({ error: "from and to must be YYYY-MM-DD dates, with from on or before to" }, { status: 400 });
    }
    range = { from, to };
  } else {
    const preset = params.get("range") as HistoryPreset;
    range = { preset: HISTORY_PRESETS.includes(preset) ? preset : "90d" };
  }

  try {
    const vm = await computeHistoryView(params.get("source") ?? ALL_SITES, range);
    if (!vm) return NextResponse.json({ error: "Unknown source" }, { status: 404 });
    return NextResponse.json(vm);
  } catch (err) {
    console.error("History read failed", err);
    return NextResponse.json({ error: "Couldn't read saved history from Firebase." }, { status: 502 });
  }
}
