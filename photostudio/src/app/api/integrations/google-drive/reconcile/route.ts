import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import { syncEventDrive } from "@/lib/drive";

export async function POST(request: Request) {
  const env = getServerEnv();
  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${env.driveWebhookSecret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (!env.driveWebhookSecret || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceSupabase();
  const { data: due } = await service
    .from("drive_connections")
    .select("event_id")
    .eq("status", "connected")
    .not("encrypted_refresh_token", "is", null)
    .lte("next_reconcile_at", new Date().toISOString())
    .limit(10);

  const results: Record<string, unknown>[] = [];
  for (const row of due ?? []) {
    try {
      const summary = await syncEventDrive(row.event_id, "delta");
      results.push({ event_id: row.event_id, ok: true, summary });
    } catch (err) {
      results.push({
        event_id: row.event_id,
        ok: false,
        error: err instanceof Error ? err.message : "sync error",
      });
    }
  }

  return NextResponse.json({ processed: results.length, results });
}
