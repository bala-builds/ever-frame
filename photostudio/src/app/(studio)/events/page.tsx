import { requireStudioPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv } from "@/lib/env";
import { EventsClient } from "@/components/EventsClient";
import { byKey, metricValue, type EventMetrics } from "@/lib/metrics";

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

  // Postgres counts these (migration 0014); summing rows here stopped at 1,000.
  const { data: metrics } = eventIds.length
    ? await service.rpc("event_metrics", { p_event_ids: eventIds })
    : { data: [] as EventMetrics[] };
  const metricMap = byKey((metrics ?? []) as EventMetrics[], "event_id");

  const enriched = (events ?? []).map((e) => ({
    ...e,
    photo_count: metricValue(metricMap, e.id, "photo_count"),
    visit_count: metricValue(metricMap, e.id, "visits"),
  }));

  return (
    <EventsClient
      initialEvents={enriched}
      eventBaseUrl={env.publicEventBaseUrl}
    />
  );
}
