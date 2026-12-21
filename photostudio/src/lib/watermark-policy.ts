// Watermark decisions, kept pure so they can be tested without Supabase or R2.
//
// The rule the product promises: once a photographer turns watermarks on, a guest
// never receives a clean full-size image. Before this file existed the guest routes
// fell back to the unwatermarked 1280/original whenever watermark_key was null,
// which is exactly the state of every photo uploaded before the flag was flipped.

export type PhotoKeys = {
  original_filename?: string | null;
  original_key?: string | null;
  thumb_320_key?: string | null;
  thumb_640_key?: string | null;
  thumb_1280_key?: string | null;
  watermark_key?: string | null;
};

export type WatermarkFlags = {
  watermark_previews: boolean;
  watermark_downloads: boolean;
};

export type PreviewResolution = {
  thumbKey: string | null;
  previewKey: string | null;
  watermarkPending: boolean;
};

export type DownloadResolution = {
  key: string | null;
  filename: string | null;
  pending: boolean;
  blocked: boolean;
};

/**
 * Guest browse and search. When previews are watermarked and the derivative is
 * missing, fall back to the 320px thumb (unusable as a clean print) and say the
 * watermark is pending, instead of serving the clean 640/1280.
 */
export function resolvePreviewKeys(photo: PhotoKeys, flags: WatermarkFlags): PreviewResolution {
  if (flags.watermark_previews) {
    if (photo.watermark_key) {
      return { thumbKey: photo.watermark_key, previewKey: photo.watermark_key, watermarkPending: false };
    }
    const tiny = photo.thumb_320_key ?? null;
    return { thumbKey: tiny, previewKey: tiny, watermarkPending: true };
  }
  return {
    thumbKey: photo.thumb_640_key ?? photo.thumb_320_key ?? null,
    previewKey: photo.thumb_1280_key ?? photo.thumb_640_key ?? null,
    watermarkPending: false,
  };
}

/**
 * Guest download. Watermarked downloads must never resolve to the original, and
 * the signed filename must match the bytes (the watermarked derivative is WebP).
 */
export function resolveDownloadTarget(photo: PhotoKeys, flags: WatermarkFlags): DownloadResolution {
  const originalName = photo.original_filename ?? "photo.jpg";
  if (flags.watermark_downloads) {
    if (photo.watermark_key) {
      return {
        key: photo.watermark_key,
        filename: withWebpExtension(originalName),
        pending: false,
        blocked: false,
      };
    }
    return { key: null, filename: null, pending: true, blocked: true };
  }
  const key = photo.original_key ?? photo.thumb_1280_key ?? null;
  if (!key) return { key: null, filename: null, pending: false, blocked: true };
  return { key, filename: originalName, pending: false, blocked: false };
}

export function withWebpExtension(filename: string): string {
  const base = filename.replace(/\.[a-z0-9]+$/i, "").trim();
  return `${base || "photo"}.webp`;
}

export function watermarkLabelFor(event: { studio_name?: string | null; title?: string | null }): string {
  const studio = (event.studio_name ?? "").trim();
  const title = (event.title ?? "").trim();
  return studio || title || "Everframe";
}

/** True when a photo is in scope for a re-render job. */
export function needsWatermarkRender(photo: PhotoKeys, flags: WatermarkFlags): boolean {
  return (flags.watermark_previews || flags.watermark_downloads) && !photo.watermark_key;
}
