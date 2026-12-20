import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { csvEscape } from "@/lib/security";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id, title, slug")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const { data: rows } = await service
    .from("analytics_events")
    .select("event_type, session_id, source_attribution, photo_id, created_at")
    .eq("event_id", id)
    .order("created_at", { ascending: false })
    .limit(10000);

  const list = rows ?? [];
  const uniqueSessions = new Set(list.map((r) => r.session_id));
  const counts: Record<string, number> = {};
  for (const r of list) {
    counts[r.event_type] = (counts[r.event_type] ?? 0) + 1;
  }

  const summary = {
    qr_visits: counts.qr_visit ?? 0,
    estimated_unique_sessions: uniqueSessions.size,
    page_views: counts.page_view ?? 0,
    gallery_opens: counts.gallery_open ?? 0,
    photo_views: counts.photo_view ?? 0,
    download_requests: counts.download_request ?? 0,
    download_completes: counts.download_complete ?? 0,
    selfie_attempts: counts.selfie_attempt ?? 0,
    selfie_completes: counts.selfie_complete ?? 0,
    selfie_zero_matches: counts.selfie_zero_match ?? 0,
  };

  const format = new URL(request.url).searchParams.get("format");
  if (format === "csv") {
    const headers = ["timestamp", "event_type", "source_attribution", "photo_id"];
    const lines = [
      headers.join(","),
      ...list.map((r) =>
        [r.created_at, r.event_type, r.source_attribution, r.photo_id ?? ""].map(csvEscape).join(","),
      ),
    ];
    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="everframe-analytics-${event.slug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({ event, summary });
}
