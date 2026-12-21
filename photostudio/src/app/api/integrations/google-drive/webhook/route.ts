import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Google sends an empty POST and wants a fast 2xx. This used to await a full
 * syncEventDrive (up to 30 downloads, three sharp passes and four uploads each)
 * inside the 60s function, so Google retried into a second concurrent sync that
 * advanced the same change token. It is a signal now: mark the connection due and
 * let the reconcile pass do the work.
 */
export async function POST(request: Request) {
  const env = getServerEnv();
  const channelId = request.headers.get("x-goog-channel-id") ?? "";
  const resourceId = request.headers.get("x-goog-resource-id") ?? "";
  const channelToken = request.headers.get("x-goog-channel-token") ?? "";
  const resourceState = request.headers.get("x-goog-resource-state") ?? "";

  if (!env.driveWebhookSecret || !safeEqual(channelToken, env.driveWebhookSecret)) {
    return NextResponse.json({ error: "Invalid webhook token" }, { status: 401 });
  }

  // Initial verification ping from Google
  if (resourceState === "sync") {
    return NextResponse.json({ ok: true, state: "sync" });
  }

  if (!channelId || !resourceId) {
    return NextResponse.json({ error: "Missing channel headers" }, { status: 400 });
  }

  const service = createServiceSupabase();
  const { data: conn } = await service
    .from("drive_connections")
    .select("event_id, status")
    .eq("watch_channel_id", channelId)
    .eq("watch_resource_id", resourceId)
    .maybeSingle();

  if (!conn || conn.status === "paused" || conn.status === "disconnected") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const { error } = await service
    .from("drive_connections")
    .update({ next_reconcile_at: new Date().toISOString() })
    .eq("event_id", conn.event_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, queued: true, event_id: conn.event_id });
}
