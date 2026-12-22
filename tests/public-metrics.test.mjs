import assert from "node:assert/strict";
import { test } from "node:test";
import { PUBLIC_METRICS, isMetricKey, pickPublic, readSwitches } from "../src/lib/public-metrics.ts";

const values = Object.fromEntries(PUBLIC_METRICS.map((m, i) => [m.key, i]));

test("nothing is shared when settings are missing or damaged", () => {
  for (const stored of [undefined, null, "true", 1, [], {}, { visitors: "true", pageviews: 1 }]) {
    assert.deepEqual(pickPublic(values, readSwitches(stored)), {});
  }
});

test("only metrics switched on are shared, and unknown keys never leak", () => {
  const on = readSwitches({ visitors: true, pageviews: false, secret: true });
  assert.deepEqual(pickPublic({ ...values, secret: 9 }, on), { visitors: 0 });
});

test("a metric that is on but has no data is left out", () => {
  assert.deepEqual(pickPublic({ ...values, visitors: null }, readSwitches({ visitors: true })), {});
});

test("isMetricKey rejects unknown and inherited names", () => {
  assert.ok(isMetricKey("visitors"));
  for (const bad of ["secret", "constructor", "__proto__", undefined, 1]) assert.equal(isMetricKey(bad), false);
});
