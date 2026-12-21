import test from "node:test";
import assert from "node:assert/strict";
import { backoffMs, classifyDriveError, driveErrorReason } from "./drive-errors.ts";

function body(reason: string): string {
  return JSON.stringify({ error: { code: 403, message: "x", errors: [{ reason }] } });
}

test("401 is always an auth failure", () => {
  assert.equal(classifyDriveError(401, body("authError")).kind, "auth");
});

test("403 rateLimitExceeded is a rate limit, not an expired token", () => {
  const r = classifyDriveError(403, body("rateLimitExceeded"));
  assert.equal(r.kind, "rate_limit");
  assert.equal(r.reason, "rateLimitExceeded");
});

test("403 userRateLimitExceeded and dailyLimitExceeded are rate limits", () => {
  assert.equal(classifyDriveError(403, body("userRateLimitExceeded")).kind, "rate_limit");
  assert.equal(classifyDriveError(403, body("dailyLimitExceeded")).kind, "rate_limit");
});

test("403 insufficientPermissions expires the connection", () => {
  assert.equal(classifyDriveError(403, body("insufficientPermissions")).kind, "auth");
});

test("an unknown 403 does not expire the connection", () => {
  assert.equal(classifyDriveError(403, body("somethingNew")).kind, "other");
  assert.equal(classifyDriveError(403, "not json").kind, "other");
});

test("429 is a rate limit and honours Retry-After", () => {
  const r = classifyDriveError(429, "", "120");
  assert.equal(r.kind, "rate_limit");
  assert.equal(r.retryAfterMs, 120_000);
});

test("5xx is neither auth nor rate limit", () => {
  assert.equal(classifyDriveError(500, "").kind, "other");
});

test("reason parser survives odd bodies", () => {
  assert.equal(driveErrorReason(JSON.stringify({ error: { status: "PERMISSION_DENIED" } })), "PERMISSION_DENIED");
  assert.equal(driveErrorReason("<html>"), null);
});

test("backoff grows and stays capped", () => {
  const a = backoffMs(0);
  const b = backoffMs(4);
  assert.ok(a >= 2_000 && a < 4_000);
  assert.ok(b >= 32_000 && b <= 61_000);
  assert.ok(backoffMs(20) <= 61_000);
});
