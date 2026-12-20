import { NextResponse } from "next/server";
import { getServerEnv, isFaceWorkerConfigured, isR2Configured } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedGetUrl } from "@/lib/r2";
import {
  getGuestEventBySlug,
  getOrCreateAnalyticsSession,
  hasGuestSession,
  isEventAccessible,
  logAnalyticsEvent,
} from "@/lib/guest-auth";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const event = await getGuestEventBySlug(slug);
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  if (!isEventAccessible(event).ok) {
    return NextResponse.json({ error: "Event unavailable" }, { status: 403 });
  }
  if (!(await hasGuestSession(event))) {
    return NextResponse.json({ error: "Access code required" }, { status: 401 });
  }
  if (!event.allow_face_search) {
    return NextResponse.json({ error: "Selfie search is disabled for this event" }, { status: 403 });
  }

  const formData = await request.formData().catch(() => null);
  const consent = formData?.get("consent") === "true";
  const selfie = formData?.get("selfie");

  if (!consent) {
    return NextResponse.json(
      { error: "Explicit consent is required before running a temporary selfie search." },
      { status: 400 },
    );
  }
  if (!selfie || !(selfie instanceof File) || selfie.size === 0) {
    return NextResponse.json({ error: "Please capture or select a clear selfie." }, { status: 400 });
  }
  if (selfie.size > 12 * 1024 * 1024) {
    return NextResponse.json({ error: "Selfie image exceeds 12 MB limit." }, { status: 400 });
  }

  if (!isFaceWorkerConfigured()) {
    return NextResponse.json(
      {
        status: "inference_not_configured",
        message:
          "Consent verified and your selfie was discarded immediately. The face-search worker is not running yet.",
        matches: [],
      },
      { status: 503 },
    );
  }

  const env = getServerEnv();
  const service = createServiceSupabase();

  // Check indexing state so guests know if photos are still being indexed
  const [{ count: totalVisible }, { count: searchableCount }] = await Promise.all([
    service
      .from("photos")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .in("status", ["visible", "indexing", "searchable"]),
    service
      .from("photos")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .eq("status", "searchable"),
  ]);

  const workerForm = new FormData();
  workerForm.append("selfie", selfie, selfie.name || "selfie.jpg");

  let workerRes: Response;
  try {
    workerRes = await fetch(`${env.faceWorkerUrl.replace(/\/$/, "")}/embed-selfie`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.faceWorkerSecret}` },
      body: workerForm,
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    return NextResponse.json(
      {
        status: "worker_unavailable",
        message: "Face-search service is starting or offline. Your selfie was discarded.",
        matches: [],
      },
      { status: 503 },
    );
  }

  const workerData = await workerRes.json().catch(() => ({}));
  if (!workerRes.ok) {
    const detailMsg =
      typeof workerData?.detail === "object"
        ? workerData.detail.message
        : workerData?.detail || "Could not process selfie. Please retake in good lighting.";
    return NextResponse.json(
      { status: "invalid_selfie", message: detailMsg, matches: [] },
      { status: workerRes.status === 422 ? 422 : 400 },
    );
  }

  const embedding: number[] = workerData.embedding;
  if (!Array.isArray(embedding) || embedding.length !== 512) {
    return NextResponse.json({ error: "Invalid embedding response" }, { status: 500 });
  }

  // Read live-tunable threshold from platform_settings, falling back to env default
  let activeThreshold = env.faceMatchThreshold;
  try {
    const { data: ps } = await service
      .from("platform_settings")
      .select("face_match_threshold")
      .eq("id", 1)
      .maybeSingle();
    if (typeof ps?.face_match_threshold === "number") {
      activeThreshold = ps.face_match_threshold;
    }
  } catch {
    // Fallback to env default if migration 0003 hasn't been run yet
  }

  // Strictly event-scoped pgvector cosine similarity search — query vector is NOT persisted
  const vectorLiteral = `[${embedding.map((v) => Number(v).toFixed(6)).join(",")}]`;
  const { data: matchRows, error: rpcErr } = await service.rpc("match_event_faces", {
    p_event_id: event.id,
    p_query: vectorLiteral,
    p_threshold: activeThreshold,
    p_limit: 100,
  });

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 500 });
  }

  const matchedIds = (matchRows ?? []).map((r: { photo_id: string }) => r.photo_id);
  const simMap = new Map<string, number>(
    (matchRows ?? []).map((r: { photo_id: string; similarity: number }) => [r.photo_id, r.similarity]),
  );

  let matches: {
    id: string;
    width: number | null;
    height: number | null;
    thumb_url: string | null;
    preview_url: string | null;
    similarity: number;
  }[] = [];

  if (matchedIds.length > 0) {
    const { data: photos } = await service
      .from("photos")
      .select("id, width, height, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key")
      .eq("event_id", event.id)
      .in("id", matchedIds)
      .in("status", ["visible", "indexing", "searchable"]);

    const r2Ready = isR2Configured();
    matches = await Promise.all(
      (photos ?? []).map(async (p) => {
        const thumbKey =
          event.watermark_previews && p.watermark_key
            ? p.watermark_key
            : p.thumb_640_key || p.thumb_320_key;
        const previewKey =
          event.watermark_previews && p.watermark_key
            ? p.watermark_key
            : p.thumb_1280_key || p.thumb_640_key;
        return {
          id: p.id,
          width: p.width,
          height: p.height,
          thumb_url: r2Ready && thumbKey ? await createPresignedGetUrl(thumbKey, { expiresIn: 600 }) : null,
          preview_url: r2Ready && previewKey ? await createPresignedGetUrl(previewKey, { expiresIn: 600 }) : null,
          similarity: Math.round((simMap.get(p.id) ?? 0) * 100),
        };
      }),
    );
    matches.sort((a, b) => b.similarity - a.similarity);
  }

  const stillIndexing = (totalVisible ?? 0) > (searchableCount ?? 0);
  const message =
    matches.length > 0
      ? `Found ${matches.length} likely matching photo(s) from this event.${stillIndexing ? " More photos are still being indexed—check back soon." : ""} Matches are automated and may be incomplete.`
      : stillIndexing
        ? "No matches yet—some photos are still being indexed. Please retry shortly."
        : "No confident matches found in this event. Try a clearer, well-lit selfie.";

  const response = NextResponse.json({
    status: "ok",
    matches,
    still_indexing: stillIndexing,
    indexed_count: searchableCount ?? 0,
    total_count: totalVisible ?? 0,
    message,
  });

  const { sessionId, source } = await getOrCreateAnalyticsSession(response);
  await logAnalyticsEvent({
    eventId: event.id,
    sessionId,
    eventType: "selfie_attempt",
    source,
  });
  await logAnalyticsEvent({
    eventId: event.id,
    sessionId,
    eventType: matches.length > 0 ? "selfie_complete" : "selfie_zero_match",
    source,
  });

  return response;
}
