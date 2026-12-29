// Anonymous feedback from Koda Live, Koda Studio and Koda Learn. Each app writes
// its own daily totals straight into this project's Firestore, using the same
// FIREBASE_SERVICE_ACCOUNT as this app. This file reads them for the Feedback tab
// and deletes them once they expire. No other settings are needed.
//   feedback_counts    one running total per app, audience, day, place, rating, reason and version
//   feedback_comments  facilitators' optional comments
//   feedback_limits    how many answers Koda Studio saved each day, to cap floods
import { db, projectId } from "./firestore";
import { RANGE_DAYS, readComment, readCount, type FeedbackData, type FeedbackRange } from "./feedback-math";
import { addDays } from "./history-math";
import { dayKey } from "./utc-days";

// Caps on one load. Newest days are read first, so a cap drops the oldest.
const MAX_COUNTS = 10_000;
const MAX_COMMENTS = 500;

const present = <T>(v: T | null): v is T => v !== null;

export async function readFeedback(range: FeedbackRange, nowMs = Date.now()): Promise<FeedbackData> {
  const to = dayKey(nowMs);
  // The longest range is 365 days, so answers past their deletion date never show.
  const from = addDays(to, 1 - RANGE_DAYS[range]);
  // A range and sort on one field needs no composite index.
  const read = (collection: string, max: number) =>
    db().collection(collection).where("day", ">=", from).orderBy("day", "desc").limit(max).get();
  const [counts, comments] = await Promise.all([read("feedback_counts", MAX_COUNTS), read("feedback_comments", MAX_COMMENTS)]);
  return {
    project: projectId(),
    from,
    to,
    counts: counts.docs.map((d) => readCount(d.data())).filter(present),
    comments: comments.docs.map((d) => readComment(d.data())).filter(present),
    truncated: counts.size === MAX_COUNTS || comments.size === MAX_COMMENTS,
  };
}

const DELETE_BATCH = 400; // Firestore allows 500 writes per batch.

/** Deletes everything past its expires_at. The daily job runs this. */
export async function deleteExpiredFeedback(nowMs = Date.now()): Promise<number> {
  const now = new Date(nowMs).toISOString();
  let deleted = 0;
  for (const collection of ["feedback_counts", "feedback_comments", "feedback_limits"]) {
    for (;;) {
      const expired = await db().collection(collection).where("expires_at", "<=", now).limit(DELETE_BATCH).get();
      if (expired.empty) break;
      const batch = db().batch();
      expired.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deleted += expired.size;
    }
  }
  return deleted;
}
