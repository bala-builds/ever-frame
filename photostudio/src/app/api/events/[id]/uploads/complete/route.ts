import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv, isFaceWorkerConfigured } from "@/lib/env";
import { deleteR2Objects, getR2ObjectBuffer, putR2Object } from "@/lib/r2";
import { detectImageMimeFromBytes } from "@/lib/security";
import { processImageVariants } from "@/lib/images";

const completeSchema = z.object({
  photo_id: z.string().uuid(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = completeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid photo_id" }, { status: 400 });
  }

  const service = createServiceSupabase();
  const [{ data: event }, { data: photo }] = await Promise.all([
    service
      .from("events")
      .select("id, owner_id, title, studio_name, watermark_previews, allow_face_search")
      .eq("id", id)
      .eq("owner_id", auth.profile.id)
      .maybeSingle(),
    service
      .from("photos")
      .select("*")
      .eq("id", parsed.data.photo_id)
      .eq("event_id", id)
      .eq("owner_id", auth.profile.id)
      .maybeSingle(),
  ]);

  if (!event || !photo) {
    return NextResponse.json({ error: "Photo or event not found" }, { status: 404 });
  }

  await service.from("photos").update({ status: "importing" }).eq("id", photo.id);

  try {
    const rawBuffer = await getR2ObjectBuffer(photo.original_key);
    const detectedMime = detectImageMimeFromBytes(rawBuffer);
    if (!detectedMime) {
      await deleteR2Objects([photo.original_key]).catch(() => undefined);
      await service
        .from("photos")
        .update({ status: "failed", error_message: "Unsupported or corrupted image file signature" })
        .eq("id", photo.id);
      return NextResponse.json({ error: "Unsupported or corrupted image signature" }, { status: 400 });
    }

    const watermarkLabel = event.watermark_previews
      ? event.studio_name || event.title || "Everframe"
      : undefined;

    const variants = await processImageVariants(rawBuffer, {
      watermarkText: watermarkLabel,
    });

    const thumb320Key = `events/${id}/thumbs/${photo.id}-320.webp`;
    const thumb640Key = `events/${id}/thumbs/${photo.id}-640.webp`;
    const thumb1280Key = `events/${id}/thumbs/${photo.id}-1280.webp`;
    const watermarkKey = variants.watermark1280
      ? `events/${id}/watermarks/${photo.id}-1280.webp`
      : null;

    await Promise.all([
      putR2Object(thumb320Key, variants.thumb320, "image/webp"),
      putR2Object(thumb640Key, variants.thumb640, "image/webp"),
      putR2Object(thumb1280Key, variants.thumb1280, "image/webp"),
      watermarkKey && variants.watermark1280
        ? putR2Object(watermarkKey, variants.watermark1280, "image/webp")
        : Promise.resolve(),
    ]);

    const { data: updated, error: updateErr } = await service
      .from("photos")
      .update({
        mime_type: detectedMime,
        file_size_bytes: rawBuffer.byteLength,
        width: variants.width,
        height: variants.height,
        thumb_320_key: thumb320Key,
        thumb_640_key: thumb640Key,
        thumb_1280_key: thumb1280Key,
        watermark_key: watermarkKey,
        status: "visible",
        error_message: null,
      })
      .eq("id", photo.id)
      .select("*")
      .single();

    if (updateErr) throw updateErr;

    // Queue asynchronous face indexing job & nudge cloud worker immediately
    if (event.allow_face_search) {
      await service.from("ingest_jobs").upsert(
        {
          event_id: id,
          photo_id: photo.id,
          job_type: "face_index",
          source: "direct",
          idempotency_key: `face_index:${photo.id}`,
          state: "queued",
          payload: { original_key: photo.original_key },
        },
        { onConflict: "idempotency_key" },
      );

      if (isFaceWorkerConfigured()) {
        const env = getServerEnv();
        fetch(`${env.faceWorkerUrl.replace(/\/$/, "")}/index/run?event_id=${encodeURIComponent(id)}&limit=10`, {
          method: "POST",
          headers: { Authorization: `Bearer ${env.faceWorkerSecret}` },
          signal: AbortSignal.timeout(5000),
        }).catch(() => undefined);
      }
    }

    return NextResponse.json({ photo: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process image";
    await service
      .from("photos")
      .update({ status: "failed", error_message: message.slice(0, 240) })
      .eq("id", photo.id);

    await service.from("ingest_jobs").upsert(
      {
        event_id: id,
        photo_id: photo.id,
        job_type: "thumbnail",
        source: "direct",
        idempotency_key: `thumbnail:${photo.id}`,
        state: "failed",
        sanitized_error: message.slice(0, 240),
      },
      { onConflict: "idempotency_key" },
    );

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
