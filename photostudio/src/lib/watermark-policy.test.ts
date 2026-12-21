import test from "node:test";
import assert from "node:assert/strict";
import {
  needsWatermarkRender,
  resolveDownloadTarget,
  resolvePreviewKeys,
  watermarkLabelFor,
  withWebpExtension,
} from "./watermark-policy.ts";

const cleanPhoto = {
  original_filename: "IMG_0421.JPG",
  original_key: "events/e1/originals/p1-IMG_0421.JPG",
  thumb_320_key: "events/e1/thumbs/p1-320.webp",
  thumb_640_key: "events/e1/thumbs/p1-640.webp",
  thumb_1280_key: "events/e1/thumbs/p1-1280.webp",
  watermark_key: null,
};

const markedPhoto = { ...cleanPhoto, watermark_key: "events/e1/watermarks/p1-1280.webp" };

test("previews on with no derivative never serve the clean 640 or 1280", () => {
  const r = resolvePreviewKeys(cleanPhoto, { watermark_previews: true, watermark_downloads: false });
  assert.equal(r.thumbKey, cleanPhoto.thumb_320_key);
  assert.equal(r.previewKey, cleanPhoto.thumb_320_key);
  assert.equal(r.watermarkPending, true);
});

test("previews on with a derivative serves it for both sizes", () => {
  const r = resolvePreviewKeys(markedPhoto, { watermark_previews: true, watermark_downloads: false });
  assert.equal(r.thumbKey, markedPhoto.watermark_key);
  assert.equal(r.previewKey, markedPhoto.watermark_key);
  assert.equal(r.watermarkPending, false);
});

test("previews off keeps the normal thumbs", () => {
  const r = resolvePreviewKeys(markedPhoto, { watermark_previews: false, watermark_downloads: false });
  assert.equal(r.thumbKey, cleanPhoto.thumb_640_key);
  assert.equal(r.previewKey, cleanPhoto.thumb_1280_key);
});

test("watermarked download without a derivative is blocked, never the original", () => {
  const r = resolveDownloadTarget(cleanPhoto, { watermark_previews: false, watermark_downloads: true });
  assert.equal(r.key, null);
  assert.equal(r.blocked, true);
  assert.equal(r.pending, true);
});

test("watermarked download serves the webp derivative under a .webp name", () => {
  const r = resolveDownloadTarget(markedPhoto, { watermark_previews: false, watermark_downloads: true });
  assert.equal(r.key, markedPhoto.watermark_key);
  assert.equal(r.filename, "IMG_0421.webp");
});

test("plain download keeps the original name and key", () => {
  const r = resolveDownloadTarget(cleanPhoto, { watermark_previews: false, watermark_downloads: false });
  assert.equal(r.key, cleanPhoto.original_key);
  assert.equal(r.filename, "IMG_0421.JPG");
});

test("download with no original falls back to the 1280, not to nothing", () => {
  const r = resolveDownloadTarget({ ...cleanPhoto, original_key: null }, { watermark_previews: false, watermark_downloads: false });
  assert.equal(r.key, cleanPhoto.thumb_1280_key);
});

test("render scope: only photos missing a derivative while a flag is on", () => {
  assert.equal(needsWatermarkRender(cleanPhoto, { watermark_previews: true, watermark_downloads: false }), true);
  assert.equal(needsWatermarkRender(cleanPhoto, { watermark_previews: false, watermark_downloads: true }), true);
  assert.equal(needsWatermarkRender(cleanPhoto, { watermark_previews: false, watermark_downloads: false }), false);
  assert.equal(needsWatermarkRender(markedPhoto, { watermark_previews: true, watermark_downloads: true }), false);
});

test("filename helper keeps only the stem", () => {
  assert.equal(withWebpExtension("holiday.final.JPG"), "holiday.final.webp");
  assert.equal(withWebpExtension("no-extension"), "no-extension.webp");
  assert.equal(withWebpExtension(""), "photo.webp");
});

test("watermark label falls back to Everframe", () => {
  assert.equal(watermarkLabelFor({ studio_name: "Lumen Studio", title: "Asha & Dev" }), "Lumen Studio");
  assert.equal(watermarkLabelFor({ studio_name: "  ", title: "Asha & Dev" }), "Asha & Dev");
  assert.equal(watermarkLabelFor({ studio_name: null, title: null }), "Everframe");
});
