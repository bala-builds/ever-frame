import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { isR2Configured } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedGetUrl } from "@/lib/r2";

const EMBEDDING_MODEL_VERSION = "arcface-mbf-w600k-v1";
const EMBEDDING_DIM = 512;
const MAX_PHOTOS_PER_CALL = 25;

type IncomingFace = { embedding: number[]; quality_score?: number; bbox?: Record<string, number> };

function isUnitVector(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length !== EMBEDDING_DIM) return false;
  let norm = 0;
  for (const v of value) {
    if (typeof v !== "number" || !Number.isFinite(v)) return false;
    norm += v * v;
  }
  return Math.abs(Math.sqrt(norm) - 1) <= 0.05;
}

/**
 * GET  — work list for the studio tab: photos that still need embeddings, with
 *        short-lived presigned URLs for the 1280px derivative.
 * POST — accepts embeddings computed in the browser (lib/face-embed-client.ts)
 *        and writes them to face_embeddings.
 *
 * Both directions replace the old Modal worker call. Nothing here runs a model.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await params;
  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const { data: pending } = await service
    .from("photos")
    .select("id, original_key, thumb_1280_key, status")
    .eq("event_id", id)
    .in("status", ["visible", "indexing"])
    .order("created_at", { ascending: true })
    .limit(MAX_PHOTOS_PER_CALL);

  const r2Ready = isR2Configured();
  const photos = await Promise.all(
    (pending ?? []).map(async (p) => {
      const key = p.thumb_1280_key || p.original_key;
      return {
        photo_id: p.id as string,
        url: r2Ready && key ? await createPresignedGetUrl(key, { expiresIn: 900 }) : null,
      };
    }),
  );

  return NextResponse.json({
    model_version: EMBEDDING_MODEL_VERSION,
    photos: photos.filter((p) => p.url),
    remaining: photos.length,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await params;
  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as
    | { model_version?: string; results?: Array<{ photo_id: string; faces: IncomingFace[] }> }
    | null;

  if (!body || !Array.isArray(body.results) || body.results.length === 0) {
    return NextResponse.json({ error: "No embeddings supplied" }, { status: 400 });
  }
  if (body.model_version && body.model_version !== EMBEDDING_MODEL_VERSION) {
    return NextResponse.json(
      { error: `Unsupported model_version. Expected ${EMBEDDING_MODEL_VERSION}.` },
      { status: 409 },
    );
  }
  if (body.results.length > MAX_PHOTOS_PER_CALL) {
    return NextResponse.json(
      { error: `Send at most ${MAX_PHOTOS_PER_CALL} photos per request` },
      { status: 413 },
    );
  }

  const photoIds = body.results.map((r) => r.photo_id);
  const { data: owned } = await service
    .from("photos")
    .select("id, event_id, status")
    .eq("event_id", id)
    .in("id", photoIds);

  const ownedIds = new Set((owned ?? []).map((p) => p.id as string));
  let indexedPhotos = 0;
  let indexedFaces = 0;
  const rejected: string[] = [];

  for (const result of body.results) {
    if (!ownedIds.has(result.photo_id)) {
      rejected.push(result.photo_id);
      continue;
    }
    const faces = (result.faces ?? []).filter((f) => isUnitVector(f.embedding));
    if (faces.length !== (result.faces ?? []).length) {
      rejected.push(result.photo_id);
      continue;
    }

    // Replace any prior vectors for this photo, same as the worker did.
    const { error: delErr } = await service
      .from("face_embeddings")
      .delete()
      .eq("photo_id", result.photo_id);
    if (delErr) {
      rejected.push(result.photo_id);
      continue;
    }

    if (faces.length > 0) {
      const { error: insErr } = await service.from("face_embeddings").insert(
        faces.map((f) => ({
          photo_id: result.photo_id,
          event_id: id,
          embedding: `[${f.embedding.map((v) => Number(v).toFixed(6)).join(",")}]`,
          model_version: EMBEDDING_MODEL_VERSION,
          quality_score: typeof f.quality_score === "number" ? f.quality_score : null,
          bbox: f.bbox ?? null,
        })),
      );
      if (insErr) {
        rejected.push(result.photo_id);
        continue;
      }
    }

    await service
      .from("photos")
      .update({ face_count: faces.length, status: "searchable" })
      .eq("id", result.photo_id);
    await service
      .from("ingest_jobs")
      .update({ state: "completed", sanitized_error: null })
      .eq("photo_id", result.photo_id)
      .eq("job_type", "face_index");

    indexedPhotos += 1;
    indexedFaces += faces.length;
  }

  return NextResponse.json({
    ok: true,
    indexed_photos: indexedPhotos,
    indexed_faces: indexedFaces,
    rejected,
  });
}
