import { NextRequest, NextResponse } from "next/server";
import { isFeedbackRange } from "@/lib/feedback-math";
import { readFeedback } from "@/lib/feedback-store";

export const dynamic = "force-dynamic";

// Anonymous feedback for the Feedback tab. proxy.ts requires a signed-in
// @bytesizedpython.org user, like the other dashboard routes.
//   ?range=7d|30d|90d|1y
export async function GET(req: NextRequest) {
  const range = req.nextUrl.searchParams.get("range") ?? "30d";
  if (!isFeedbackRange(range)) return NextResponse.json({ error: "Unknown range" }, { status: 400 });
  try {
    return NextResponse.json(await readFeedback(range), { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("Feedback read failed", err);
    return NextResponse.json({ error: "Couldn't read feedback from Firebase." }, { status: 502 });
  }
}
