import { test } from "node:test";
import assert from "node:assert/strict";
import { daysToFetch, dayKey, lastCompleteDays, startOfDay } from "../src/lib/utc-days.ts";

const at = (s) => Date.parse(s);

test("lastCompleteDays excludes today and is oldest first", () => {
  const days = lastCompleteDays(at("2026-12-21T04:17:00Z"), 3).map(dayKey);
  assert.deepEqual(days, ["2026-12-18", "2026-12-19", "2026-12-20"]);
});

test("startOfDay floors to midnight UTC", () => {
  assert.equal(new Date(startOfDay(at("2026-12-20T23:59:59.999Z"))).toISOString(), "2026-12-20T00:00:00.000Z");
});

test("daysToFetch refreshes recent days and resumes the unsaved older ones, newest first", () => {
  const days = lastCompleteDays(Date.parse("2026-12-22T03:00:00Z"), 6); // Dec 16 to 21
  const saved = new Set(["2026-12-21", "2026-12-20", "2026-12-19", "2026-12-18"]);
  assert.deepEqual(daysToFetch(days, saved, 3).map(dayKey), ["2026-12-21", "2026-12-20", "2026-12-19", "2026-12-17", "2026-12-16"]);
  assert.equal(daysToFetch(days, new Set(), 3).length, 6);
});
