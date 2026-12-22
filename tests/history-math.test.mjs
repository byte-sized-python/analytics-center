import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, daysBetween, gapPath, isDay, mergeRows, pickGrain, toBuckets } from "../src/lib/history-math.ts";

test("isDay accepts only real calendar days", () => {
  assert.ok(isDay("2028-02-29"));
  for (const bad of ["2026-02-29", "2026-02-30", "2026-13-01", "2026-1-1", "", null, undefined]) assert.equal(isDay(bad), false);
});

test("addDays and daysBetween cross month, year and DST boundaries", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.deepEqual(daysBetween("2026-03-07", "2026-03-09"), ["2026-03-07", "2026-03-08", "2026-03-09"]);
  assert.deepEqual(daysBetween("2026-03-09", "2026-03-07"), []);
});

test("pickGrain widens buckets as the window grows", () => {
  assert.deepEqual([1, 92, 93, 730, 731].map(pickGrain), ["day", "day", "week", "week", "month"]);
});

test("weeks count back from the last day, so only the first can be partial", () => {
  const b = toBuckets(daysBetween("2026-12-20", "2026-12-28"), "week");
  assert.deepEqual(b.map((x) => [x.start, x.end, x.days.length]), [
    ["2026-12-20", "2026-12-21", 2],
    ["2026-12-22", "2026-12-28", 7],
  ]);
});

test("months split on the calendar month", () => {
  const b = toBuckets(daysBetween("2026-12-30", "2027-01-02"), "month");
  assert.deepEqual(b.map((x) => [x.start, x.end]), [["2026-12-30", "2026-12-31"], ["2027-01-01", "2027-01-02"]]);
});

test("mergeRows sums by key, sorts, and tolerates missing lists", () => {
  const day1 = [{ key: "US", visitors: 2, pageviews: 9 }, { key: "", visitors: 1, pageviews: 1 }];
  const day2 = [{ key: "IN", visitors: 5, pageviews: 5 }, { key: "US", visitors: 1, pageviews: 1 }];
  assert.deepEqual(mergeRows([day1, undefined, day2]).map((r) => [r.key, r.visitors]), [["IN", 5], ["US", 3], ["", 1]]);
  assert.equal(mergeRows([day1, day2], "pageviews")[0].key, "US");
  assert.equal(day1[0].visitors, 2, "inputs are not mutated");
});

test("gapPath breaks the line at missing days instead of drawing zero", () => {
  const p = gapPath([10, 5, null, 0, 10], 10, 100, 50, 0, 0);
  assert.equal(p.line, "M 0 0 L 25 25 M 75 50 L 100 0");
  assert.equal(p.points[2], null);
  assert.deepEqual(p.points[3], { x: 75, y: 50 });
});

test("gapPath handles a lone point and no data", () => {
  assert.equal(gapPath([5], 10, 100, 50, 0, 0).line, "M 0 25 L 0.1 25");
  assert.deepEqual(gapPath([null, null], 1, 100, 50, 0, 0), { line: "", area: "", points: [null, null] });
});
