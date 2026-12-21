import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedGetUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";
import {
import { RATE_LIMITS, hitRateLimit, rateLimitKey } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security";
  getGuestEventBySlug,
  getOrCreateAnalyticsSession,
  hasGuestSession,
  isEventAccessible,
  logAnalyticsEvent,
} from "@/lib/guest-auth";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string; photoId: string }> },
) {
  const { slug, photoId } = await params;
  const event = await getGuestEventBySlug(slug);
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const available = isEventAccessible(event);
  if (!available.ok) return NextResponse.json({ error: available.reason }, { status: 403 });

  if (!(await hasGuestSession(event))) {
    return NextResponse.json({ error: "Access code required" }, { status: 401 });
  }
  if (!event.allow_downloads) {
    return NextResponse.json({ error: "Downloads are disabled for this event" }, { status: 403 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });
  }

  const service = createServiceSupabase();

  // Downloads had no limiter at all, and every call issues a signed URL to the
  // full-resolution original.
  const ipHash = hashIp(_req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local");
  const limit = await hitRateLimit(
    service,
    rateLimitKey("download", event.id, ipHash),
    RATE_LIMITS.download,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many downloads from this connection. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const { data: photo } = await service
    .from("photos")
    .select("id, original_filename, original_key, thumb_1280_key, watermark_key, status")
    .eq("id", photoId)
    .eq("event_id", event.id)
    .in("status", ["visible", "indexing", "searchable"])
    .maybeSingle();

  if (!photo) return NextResponse.json({ error: "Photo not found" }, { status: 404 });

  const targetKey = event.watermark_downloads && photo.watermark_key
    ? photo.watermark_key
    : photo.original_key || photo.thumb_1280_key;

  const downloadUrl = await createPresignedGetUrl(targetKey, {
    expiresIn: 180,
    downloadFilename: photo.original_filename,
  });

  const response = NextResponse.json({ download_url: downloadUrl });
  const { sessionId, source } = await getOrCreateAnalyticsSession(response);
  await logAnalyticsEvent({
    eventId: event.id,
    sessionId,
    eventType: "download_request",
    source,
    photoId: photo.id,
  });

  return response;
}
