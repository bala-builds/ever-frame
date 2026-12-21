import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/auth";
import { num } from "@/lib/metrics";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const service = createServiceSupabase();

  // One aggregate call (migration 0014). Selecting the rows and counting them in
  // JavaScript reported exactly 1,000 photos and a wrong storage figure past that.
  const [{ data: totals }, { count: openReports }] = await Promise.all([
    service.rpc("platform_totals"),
    service.from("photo_removal_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);

  const t = ((totals ?? [])[0] ?? {}) as Record<string, unknown>;

  return NextResponse.json({
    total_photographers: num(t.total_photographers),
    active_photographers: num(t.active_photographers),
    pending_photographers: num(t.pending_photographers),
    total_events: num(t.total_events),
    live_events: num(t.live_events),
    archived_events: num(t.archived_events),
    total_photos: num(t.total_photos),
    storage_used_bytes: num(t.storage_used_bytes),
    failed_jobs: num(t.failed_jobs),
    queued_jobs: num(t.queued_jobs),
    qr_visits: num(t.qr_visits),
    estimated_unique_guests: num(t.unique_guests),
    selfie_searches: num(t.selfie_searches),
    downloads: num(t.downloads),
    open_reports: openReports ?? 0,
  });
}
