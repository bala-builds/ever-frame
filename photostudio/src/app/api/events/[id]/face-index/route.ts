import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { getServerEnv, isFaceWorkerConfigured } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  if (!isFaceWorkerConfigured()) {
    return NextResponse.json({ error: "Face worker not configured" }, { status: 503 });
  }

  const { id } = await params;
  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  // Ensure any visible/unindexed photos have a queued face_index job
  const { data: unindexed } = await service
    .from("photos")
    .select("id, original_key")
    .eq("event_id", id)
    .eq("status", "visible");

  if (unindexed && unindexed.length > 0) {
    await service.from("ingest_jobs").upsert(
      unindexed.map((p) => ({
        event_id: id,
        photo_id: p.id,
        job_type: "face_index",
        source: "system",
        idempotency_key: `face_index:${p.id}`,
        state: "queued",
        payload: { original_key: p.original_key },
      })),
      { onConflict: "idempotency_key", ignoreDuplicates: true },
    );
  }

  const env = getServerEnv();
  const res = await fetch(
    `${env.faceWorkerUrl.replace(/\/$/, "")}/index/run?event_id=${encodeURIComponent(id)}&limit=50`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${env.faceWorkerSecret}` },
      signal: AbortSignal.timeout(120000),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return NextResponse.json({ error: data.detail || "Indexer failed" }, { status: 500 });
  }
  return NextResponse.json(data);
}
