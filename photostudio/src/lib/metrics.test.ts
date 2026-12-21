import test from "node:test";
import assert from "node:assert/strict";
import { byKey, metricValue, num } from "./metrics.ts";

const rows = [
  { event_id: "e1", photo_count: "1500", visits: 12 },
  { event_id: "e2", photo_count: 3, visits: "0" },
];

test("bigint strings become numbers", () => {
  assert.equal(num("1500"), 1500);
  assert.equal(num(3), 3);
  assert.equal(num(null), 0);
  assert.equal(num("not a number"), 0);
});

test("counts above the 1,000 row cap survive", () => {
  const map = byKey(rows, "event_id");
  assert.equal(metricValue(map, "e1", "photo_count"), 1500);
});

test("a missing event reads as zero, not undefined", () => {
  const map = byKey(rows, "event_id");
  assert.equal(metricValue(map, "e9", "photo_count"), 0);
  assert.equal(metricValue(map, "e9", "visits"), 0);
});

test("byKey ignores rows without a usable key", () => {
  const map = byKey([{ event_id: "e1" }, { event_id: null }, {}] as never, "event_id");
  assert.deepEqual(Object.keys(map), ["e1"]);
});

test("an empty result set is empty, not a crash", () => {
  assert.deepEqual(byKey(null, "event_id"), {});
  assert.deepEqual(byKey(undefined, "event_id"), {});
});
