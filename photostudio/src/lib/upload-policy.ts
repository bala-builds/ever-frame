// Upload decisions kept pure so they can be tested without sharp, R2 or Supabase.

/**
 * sharp's rotate() auto-orients the pixels, but metadata() reports the dimensions
 * as stored. A phone portrait (4032x3024 with EXIF Orientation 6) therefore used to
 * be stored as 4032x3024 while the thumbnails it produced were 3024x4032, so every
 * portrait photo rendered in a landscape frame in the guest gallery.
 */
export function orientDimensions(
  width: number,
  height: number,
  orientation?: number | null,
): { width: number; height: number } {
  if (typeof orientation === "number" && orientation >= 5 && orientation <= 8) {
    return { width: height, height: width };
  }
  return { width, height };
}

/** How far the stored object may differ from the size the client declared. */
export const MAX_DECLARED_SIZE_DRIFT_BYTES = 64 * 1024;

export function isSizeMismatch(declared: number | string | null | undefined, actual: number): boolean {
  const declaredBytes = Number(declared ?? 0);
  if (!Number.isFinite(declaredBytes) || declaredBytes <= 0) return false;
  if (!Number.isFinite(actual) || actual <= 0) return true;
  return Math.abs(actual - declaredBytes) > MAX_DECLARED_SIZE_DRIFT_BYTES;
}

/** An upload that never finished leaves a row behind that no button can remove. */
export const STALE_UPLOAD_MS = 60 * 60 * 1000;

export type UploadRow = {
  id?: string | null;
  status?: string | null;
  created_at?: string | null;
};

export function isStaleUpload(row: UploadRow, nowMs: number, staleMs = STALE_UPLOAD_MS): boolean {
  if (row.status !== "pending" && row.status !== "importing") return false;
  const created = row.created_at ? Date.parse(row.created_at) : NaN;
  if (!Number.isFinite(created)) return false;
  return nowMs - created > staleMs;
}
