import test from "node:test";
import assert from "node:assert/strict";
import { RATE_LIMITS, formatGuestCursor, parseGuestCursor, rateLimitKey } from "./guest-limits.ts";

test("keys are stable and scoped", () => {
  assert.equal(rateLimitKey("search", "evt1", "ip9"), "search:evt1:ip9");
  assert.notEqual(rateLimitKey("search", "evt1", "ip9"), rateLimitKey("download", "evt1", "ip9"));
});

test("the review's limits are in force", () => {
  assert.equal(RATE_LIMITS.selfieSearch.limit, 5);
  assert.equal(RATE_LIMITS.selfieSearch.windowSeconds, 600);
  assert.equal(RATE_LIMITS.accessCodeFailures.limit, 50);
  assert.equal(RATE_LIMITS.download.limit, 60);
});

test("a cursor carries the timestamp and the id", () => {
  const cursor = formatGuestCursor("2026-12-21T10:00:00.000Z", "photo-7");
  assert.deepEqual(parseGuestCursor(cursor), {
    createdAt: "2026-12-21T10:00:00.000Z",
    id: "photo-7",
  });
});

test("an old-style bare timestamp cursor still works", () => {
  assert.deepEqual(parseGuestCursor("2026-12-21T10:00:00.000Z"), {
    createdAt: "2026-12-21T10:00:00.000Z",
    id: null,
  });
});

test("no cursor and empty cursors are null", () => {
  assert.equal(parseGuestCursor(null), null);
  assert.equal(parseGuestCursor(""), null);
});
