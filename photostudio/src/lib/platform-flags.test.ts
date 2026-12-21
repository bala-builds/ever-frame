import test from "node:test";
import assert from "node:assert/strict";
import { resolvePlatformFlags } from "./platform-flags.ts";

test("stored false turns a feature off", () => {
  assert.deepEqual(resolvePlatformFlags({ enable_face_search: false, enable_drive_sync: false }), {
    faceSearchEnabled: false,
    driveSyncEnabled: false,
  });
  assert.deepEqual(resolvePlatformFlags({ enable_face_search: false, enable_drive_sync: true }), {
    faceSearchEnabled: false,
    driveSyncEnabled: true,
  });
});

test("stored true and missing rows leave features on", () => {
  const on = { faceSearchEnabled: true, driveSyncEnabled: true };
  assert.deepEqual(resolvePlatformFlags({ enable_face_search: true, enable_drive_sync: true }), on);
  assert.deepEqual(resolvePlatformFlags(null), on);
  assert.deepEqual(resolvePlatformFlags(undefined), on);
  assert.deepEqual(resolvePlatformFlags({ enable_face_search: null, enable_drive_sync: null }), on);
});
