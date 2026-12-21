import test from "node:test";
import assert from "node:assert/strict";
import { isSizeMismatch, isStaleUpload, orientDimensions } from "./upload-policy.ts";

test("portrait phone photo dimensions are swapped after orientation", () => {
  // 4032x3024 stored with EXIF Orientation 6 is a portrait photo.
  assert.deepEqual(orientDimensions(4032, 3024, 6), { width: 3024, height: 4032 });
  assert.deepEqual(orientDimensions(4032, 3024, 8), { width: 3024, height: 4032 });
});

test("landscape and unrotated photos keep their dimensions", () => {
  assert.deepEqual(orientDimensions(4032, 3024, 1), { width: 4032, height: 3024 });
  assert.deepEqual(orientDimensions(4032, 3024, null), { width: 4032, height: 3024 });
  assert.deepEqual(orientDimensions(1200, 800, 3), { width: 1200, height: 800 });
});

test("a size mismatch is caught but small drift is allowed", () => {
  assert.equal(isSizeMismatch(1_000_000, 1_000_000 + 40_000), false);
  assert.equal(isSizeMismatch(1, 200_000_000), true);
  assert.equal(isSizeMismatch("1000", 200_000), true);
});

test("an unknown declared size is not treated as a mismatch", () => {
  assert.equal(isSizeMismatch(null, 1234), false);
  assert.equal(isSizeMismatch(0, 1234), false);
  assert.equal(isSizeMismatch(undefined, 1234), false);
});

const now = Date.parse("2026-12-21T12:00:00.000Z");

test("an upload stuck for over an hour is stale", () => {
  assert.equal(isStaleUpload({ status: "pending", created_at: "2026-12-21T10:00:00.000Z" }, now), true);
  assert.equal(isStaleUpload({ status: "importing", created_at: "2026-12-21T11:30:00.000Z" }, now), false);
});

test("finished photos are never swept", () => {
  assert.equal(isStaleUpload({ status: "visible", created_at: "2026-12-19T10:00:00.000Z" }, now), false);
  assert.equal(isStaleUpload({ status: "failed", created_at: "2026-12-19T10:00:00.000Z" }, now), false);
});

test("a row with no usable timestamp is left alone", () => {
  assert.equal(isStaleUpload({ status: "pending", created_at: null }, now), false);
  assert.equal(isStaleUpload({ status: "pending", created_at: "not a date" }, now), false);
});
