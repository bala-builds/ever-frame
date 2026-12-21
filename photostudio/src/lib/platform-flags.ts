export interface PlatformFlags {
  faceSearchEnabled: boolean;
  driveSyncEnabled: boolean;
}

export interface PlatformFlagRow {
  enable_face_search?: boolean | null;
  enable_drive_sync?: boolean | null;
}

/**
 * Turns the admin settings row into two feature flags.
 *
 * enable_face_search and enable_drive_sync were written by the admin page and read by
 * nothing, so neither toggle did anything. They are now hard gates. A missing row or a
 * null column means "not configured" and keeps the feature on: the gates exist so an
 * administrator can turn a feature off, not to break a deployment whose settings row
 * predates them.
 */
export function resolvePlatformFlags(row: PlatformFlagRow | null | undefined): PlatformFlags {
  return {
    faceSearchEnabled: row?.enable_face_search !== false,
    driveSyncEnabled: row?.enable_drive_sync !== false,
  };
}

export const FACE_SEARCH_DISABLED_MESSAGE =
  "Face search is turned off for this platform. An administrator can enable it in the admin settings.";

export const DRIVE_SYNC_DISABLED_MESSAGE =
  "Google Drive sync is turned off for this platform. An administrator can enable it in the admin settings.";
