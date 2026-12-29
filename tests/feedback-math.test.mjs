import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFeedbackView, commentsCsv, contextLabel, countsCsv, filterFeedback, isFeedbackRange, readComment, readCount } from "../src/lib/feedback-math.ts";
import { daysBetween, toBuckets } from "../src/lib/history-math.ts";

const row = (over = {}) => ({ day: "2026-12-28", app: "studio", audience: "student", context: "exercise:hello-world", rating: "up", tag: null, version: "abc1234", count: 1, ...over });
const buckets = toBuckets(daysBetween("2026-12-27", "2026-12-29"), "day");

test("only valid records are kept, with only the known fields", () => {
  assert.deepEqual(readCount({ ...row(), expires_at: "x", email: "x" }), row());
  for (const bad of [{ rating: "love" }, { app: "other" }, { audience: "admin" }, { count: 0 }, { count: "3" }, { day: null }, { context: 1 }]) {
    assert.equal(readCount(row(bad)), null);
  }
  assert.equal(readComment(row()), null);
  const comment = readComment({ ...row({ app: "live" }), comment: "Nice", uid: "x" });
  assert.deepEqual(Object.keys(comment).sort(), ["app", "comment", "context", "day", "rating", "tag", "version"]);
});

test("totals add up the counts, not the records, and quiet days stay in the trend", () => {
  const view = buildFeedbackView([row({ count: 4 }), row({ rating: "down", tag: "broken", count: 2 }), row({ day: "2026-12-29", app: "learn" })], buckets);
  assert.deepEqual(view.totals, { up: 5, meh: 0, down: 2, total: 7 });
  assert.deepEqual(view.trend.map((t) => [t.start, t.total]), [["2026-12-27", 0], ["2026-12-28", 6], ["2026-12-29", 1]]);
  assert.deepEqual(view.apps.map((a) => [a.app, a.total]), [["studio", 6], ["learn", 1]]);
  assert.deepEqual(view.tags, [{ tag: "broken", count: 2 }]);
});

test("the lowest list needs three answers and skips places everyone liked", () => {
  const view = buildFeedbackView(
    [
      row({ context: "a", rating: "down", count: 2 }),
      row({ context: "b", rating: "up", count: 9 }),
      row({ context: "c", rating: "meh", count: 3 }),
      row({ context: "d", rating: "down", count: 3 }),
    ],
    buckets
  );
  assert.deepEqual(view.lowest.map((p) => p.context), ["d", "c"]);
});

test("filters apply to ratings and comments, and students never have comments", () => {
  const data = { counts: [row(), row({ app: "live", audience: "facilitator" })], comments: [{ ...row({ app: "live" }), comment: "Hi" }] };
  const sizes = (app, audience) => Object.values(filterFeedback(data, { app, audience })).map((l) => l.length);
  assert.deepEqual(sizes("all", "all"), [2, 1]);
  assert.deepEqual(sizes("studio", "all"), [1, 0]);
  assert.deepEqual(sizes("all", "student"), [1, 0]);
});

test("exports put the newest day first and keep the raw place name", () => {
  const [head, ...rows] = countsCsv([row({ day: "2026-12-01" }), row({ tag: "too_hard", count: 12 })]);
  assert.equal(head.length, rows[0].length);
  assert.deepEqual(rows[0], ["2026-12-28", "studio", "student", "exercise:hello-world", "Good", "Too hard", "abc1234", "12"]);
  assert.equal(rows[1][0], "2026-12-01");
  const comments = commentsCsv([{ ...row(), comment: "Loved it" }]);
  assert.equal(comments[0].length, comments[1].length);
  assert.equal(comments[1].at(-1), "Loved it");
});

test("labels and ranges", () => {
  assert.equal(contextLabel("lesson:variables_sports_68"), "Variables sports 68");
  assert.equal(contextLabel("playground"), "Playground");
  assert.ok(isFeedbackRange("1y"));
  for (const bad of ["all", "toString", null, 7]) assert.equal(isFeedbackRange(bad), false);
});
