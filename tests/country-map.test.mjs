import assert from "node:assert/strict";
import { test } from "node:test";
import { countryName } from "../src/lib/country-map.ts";

test("countryName names countries missing from the map table and passes odd keys through", () => {
  assert.equal(countryName("CA"), "Canada");
  assert.equal(countryName("IS"), "Iceland");
  assert.equal(countryName("not a code"), "not a code");
});
