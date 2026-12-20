import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { generateOpaqueToken, sha256Hex } from "@/lib/security";
import { cached } from "@/lib/guest-cache";

export interface GuestEventRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  event_date: string;
  studio_name: string;
  cover_key: string | null;
  status: string;
  access_mode: "unlisted" | "private_code";
  access_version: number;
  allow_browse: boolean;
  allow_face_search: boolean;
  allow_downloads: boolean;
  watermark_previews: boolean;
  watermark_downloads: boolean;
  expires_at: string | null;
}

// Keep event metadata TTL short (5s) so unpublishing or rotating access codes
// propagates quickly across multiple Vercel serverless instances.
const EVENT_CACHE_TTL_MS = 5_000;
const COUNT_CACHE_TTL_MS = 60_000;

export async function getGuestEventBySlug(slug: string): Promise<GuestEventRow | null> {
  // The event row changes rarely (status, access mode, feature flags) but is read
  // on every guest request. 30s of staleness is the trade for one less round trip;
  // studio writes invalidate this process immediately.
  return cached(`event:${slug}`, EVENT_CACHE_TTL_MS, async () => {
    const service = createServiceSupabase();
    const { data } = await service
      .from("events")
      .select(
        "id, slug, title, description, event_date, studio_name, cover_key, status, access_mode, access_version, allow_browse, allow_face_search, allow_downloads, watermark_previews, watermark_downloads, expires_at",
      )
      .eq("slug", slug)
      .maybeSingle();

    return (data as GuestEventRow) ?? null;
  });
}

/**
 * Photo counts used to tell a guest whether indexing is still running.
 * Two exact counts per selfie search is a full scan of the event's photos on
 * every search, so they are cached per event for a minute instead.
 */
export async function getEventIndexCounts(
  event: GuestEventRow,
): Promise<{ totalVisible: number; searchableCount: number }> {
  return cached(`counts:${event.slug}`, COUNT_CACHE_TTL_MS, async () => {
    const service = createServiceSupabase();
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
    return { totalVisible: totalVisible ?? 0, searchableCount: searchableCount ?? 0 };
  });
}

export function isEventAccessible(event: GuestEventRow): { ok: boolean; reason?: string } {
  if (event.status !== "published") {
    return { ok: false, reason: "This event gallery is currently unavailable." };
  }
  if (event.expires_at && new Date(event.expires_at).getTime() < Date.now()) {
    return { ok: false, reason: "This event gallery has expired." };
  }
  return { ok: true };
}

export async function hasGuestSession(event: GuestEventRow): Promise<boolean> {
  if (event.access_mode === "unlisted") return true;
  const cookieStore = await cookies();
  const token = cookieStore.get(`ef_ev_${event.slug}`)?.value;
  if (!token) return false;

  const service = createServiceSupabase();
  const tokenHash = sha256Hex(token);
  const { data } = await service
    .from("event_access_sessions")
    .select("id, access_version, expires_at")
    .eq("event_id", event.id)
    .eq("session_token_hash", tokenHash)
    .maybeSingle();

  if (!data) return false;
  if (data.access_version !== event.access_version) return false;
  if (new Date(data.expires_at).getTime() < Date.now()) return false;
  return true;
}

export async function getOrCreateAnalyticsSession(response?: NextResponse): Promise<{
  sessionId: string;
  source: "qr" | "direct_link";
}> {
  const cookieStore = await cookies();
  let sessionId = cookieStore.get("ef_sid")?.value;
  const srcCookie = cookieStore.get("ef_src")?.value;
  const source: "qr" | "direct_link" = srcCookie === "qr" ? "qr" : "direct_link";

  if (!sessionId) {
    sessionId = generateOpaqueToken(12);
    if (response) {
      response.cookies.set("ef_sid", sessionId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
    }
  }

  return { sessionId, source };
}

export async function logAnalyticsEvent(params: {
  eventId: string;
  sessionId: string;
  eventType:
    | "qr_visit"
    | "page_view"
    | "gallery_open"
    | "photo_view"
    | "download_request"
    | "download_complete"
    | "selfie_attempt"
    | "selfie_complete"
    | "selfie_zero_match";
  source: "qr" | "direct_link" | "unknown";
  photoId?: string;
  dedupeKey?: string;
}) {
  const service = createServiceSupabase();
  try {
    await service.from("analytics_events").upsert(
      {
        event_id: params.eventId,
        session_id: params.sessionId,
        event_type: params.eventType,
        source_attribution: params.source,
        photo_id: params.photoId ?? null,
        dedupe_key: params.dedupeKey ?? null,
      },
      params.dedupeKey ? { onConflict: "dedupe_key", ignoreDuplicates: true } : undefined,
    );
  } catch {
    // Non-blocking analytics logging
  }
}
