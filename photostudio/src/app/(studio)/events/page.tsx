import { requireStudioPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv } from "@/lib/env";
import { EventsClient } from "@/components/EventsClient";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const profile = await requireStudioPage();
  const service = createServiceSupabase();
  const env = getServerEnv();

  const { data: events } = await service
    .from("events")
    .select(
      "id, slug, qr_token, title, event_date, status, access_mode, allow_browse, allow_face_search",
    )
    .eq("owner_id", profile.id)
    .order("created_at", { ascending: false });

  const eventIds = (events ?? []).map((e) => e.id);
  const photoCounts: Record<string, number> = {};
  const visitCounts: Record<string, number> = {};

  if (eventIds.length > 0) {
    const [{ data: photos }, { data: visits }] = await Promise.all([
      service
        .from("photos")
        .select("event_id")
        .in("event_id", eventIds)
        .neq("status", "removed"),
      service
        .from("analytics_events")
        .select("event_id")
        .in("event_id", eventIds)
        .in("event_type", ["qr_visit", "page_view"]),
    ]);

    for (const p of photos ?? []) {
      photoCounts[p.event_id] = (photoCounts[p.event_id] ?? 0) + 1;
    }
    for (const v of visits ?? []) {
      visitCounts[v.event_id] = (visitCounts[v.event_id] ?? 0) + 1;
    }
  }

  const enriched = (events ?? []).map((e) => ({
    ...e,
    photo_count: photoCounts[e.id] ?? 0,
    visit_count: visitCounts[e.id] ?? 0,
  }));

  return (
    <EventsClient
      initialEvents={enriched}
      eventBaseUrl={env.publicEventBaseUrl}
      storageUsedBytes={Number(profile.storage_used_bytes ?? 0)}
      storageQuotaBytes={Number(profile.storage_quota_bytes ?? 10737418240)}
    />
  );
}
