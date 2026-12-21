import sharp from "sharp";

// sharp refuses any input above its own pixel ceiling before our dimension check
// runs, so the limit is set explicitly on every call and the check below uses the
// same number. The old check allowed 20000x20000 (400 megapixels); anything between
// that and sharp's 16383x16383 ceiling passed the check and then threw
// "Input image exceeds pixel limit", which was stored as the photo's error message.
const MAX_DIMENSION = 16383;
const MAX_INPUT_PIXELS = MAX_DIMENSION * MAX_DIMENSION; // 268,402,689
const SHARP_LIMITS = { failOn: "error" as const, limitInputPixels: MAX_INPUT_PIXELS };

export interface ProcessedVariants {
  width: number;
  height: number;
  thumb320: Buffer;
  thumb640: Buffer;
  thumb1280: Buffer;
  watermark1280?: Buffer;
}

function buildWatermarkSvg(width: number, height: number, label: string): Buffer {
  const safeLabel = label.replace(/[<>&"']/g, "").slice(0, 40) || "Everframe Preview";
  const fontSize = Math.max(18, Math.round(width / 28));
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <style>
        .wm { fill: rgba(255,255,255,0.42); font-family: Arial, sans-serif; font-weight: 600; font-size: ${fontSize}px; letter-spacing: 2px; }
        .wm-shadow { fill: rgba(0,0,0,0.28); font-family: Arial, sans-serif; font-weight: 600; font-size: ${fontSize}px; letter-spacing: 2px; }
      </style>
      <g transform="rotate(-24 ${width / 2} ${height / 2})">
        <text x="50%" y="32%" text-anchor="middle" class="wm-shadow" dx="2" dy="2">${safeLabel}</text>
        <text x="50%" y="32%" text-anchor="middle" class="wm">${safeLabel}</text>
        <text x="50%" y="55%" text-anchor="middle" class="wm-shadow" dx="2" dy="2">${safeLabel}</text>
        <text x="50%" y="55%" text-anchor="middle" class="wm">${safeLabel}</text>
        <text x="50%" y="78%" text-anchor="middle" class="wm-shadow" dx="2" dy="2">${safeLabel}</text>
        <text x="50%" y="78%" text-anchor="middle" class="wm">${safeLabel}</text>
      </g>
    </svg>
  `;
  return Buffer.from(svg);
}

/**
 * Decodes source bytes, auto-orients, strips EXIF/GPS metadata,
 * generates 320/640/1280 px WebP thumbnails, and optionally a watermarked preview.
 */
export async function processImageVariants(
  input: Buffer,
  options?: { watermarkText?: string },
): Promise<ProcessedVariants> {
  const base = sharp(input, SHARP_LIMITS).rotate();
  const meta = await base.metadata();

  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < 1 || height < 1) {
    throw new Error("Invalid image dimensions");
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION || width * height > MAX_INPUT_PIXELS) {
    throw new Error(
      `Image is too large (${width}x${height}). The limit is ${MAX_DIMENSION} pixels on the longest side and ${MAX_INPUT_PIXELS} pixels in total (about 268 megapixels).`,
    );
  }

  const [thumb320, thumb640, thumb1280] = await Promise.all([
    sharp(input, SHARP_LIMITS).rotate().resize({ width: 320, withoutEnlargement: true }).webp({ quality: 76 }).toBuffer(),
    sharp(input, SHARP_LIMITS).rotate().resize({ width: 640, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
    sharp(input, SHARP_LIMITS).rotate().resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer(),
  ]);

  let watermark1280: Buffer | undefined;
  if (options?.watermarkText) {
    const wmMeta = await sharp(thumb1280, SHARP_LIMITS).metadata();
    const w = wmMeta.width ?? 640;
    const h = wmMeta.height ?? 480;
    const overlay = buildWatermarkSvg(w, h, options.watermarkText);
    watermark1280 = await sharp(thumb1280, SHARP_LIMITS)
      .composite([{ input: overlay, gravity: "center" }])
      .webp({ quality: 82 })
      .toBuffer();
  }

  return {
    width,
    height,
    thumb320,
    thumb640,
    thumb1280,
    watermark1280,
  };
}
