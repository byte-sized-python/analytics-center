import assert from "node:assert/strict";
import { test } from "node:test";
import { toCsv } from "../src/lib/csv.ts";

test("quotes, commas and line breaks survive", () => {
  assert.equal(toCsv([["a", 'say "hi", ok'], ["1", "two\nlines"]]), '"a","say ""hi"", ok"\n"1","two\nlines"');
});

test("typed text can't run as a spreadsheet formula, and numbers stay numbers", () => {
  assert.equal(toCsv([["=1+1", "+cmd", "-x", "@SUM(A1)", "\t=1"]]), `"'=1+1","'+cmd","'-x","'@SUM(A1)","'\t=1"`);
  assert.equal(toCsv([["-5", "+3.2", "2026-12-29", "a=b"]]), '"-5","+3.2","2026-12-29","a=b"');
});
