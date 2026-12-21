import test from "node:test";
import assert from "node:assert/strict";
import { storageKeysFor } from "./photo-removal.ts";

test("every stored object for a photo is listed", () => {
  const keys = storageKeysFor({
    id: "p1",
    original_key: "events/e1/originals/p1.jpg",
    thumb_320_key: "events/e1/thumbs/p1-320.webp",
    thumb_640_key: "events/e1/thumbs/p1-640.webp",
    thumb_1280_key: "events/e1/thumbs/p1-1280.webp",
    watermark_key: "events/e1/watermarks/p1-1280.webp",
  });
  assert.equal(keys.length, 5);
  assert.ok(keys.includes("events/e1/originals/p1.jpg"));
  assert.ok(keys.includes("events/e1/watermarks/p1-1280.webp"));
});

test("missing and empty keys are dropped, not sent as nulls", () => {
  const keys = storageKeysFor({
    id: "p1",
    original_key: "events/e1/originals/p1.jpg",
    thumb_320_key: null,
    thumb_640_key: "",
    thumb_1280_key: undefined,
  });
  assert.deepEqual(keys, ["events/e1/originals/p1.jpg"]);
});

test("a photo with no objects yields an empty list", () => {
  assert.deepEqual(storageKeysFor({ id: "p1" }), []);
});
