import { formatBytes, requireAdminPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv } from "@/lib/env";
import { AdminEventsClient } from "@/components/AdminEventsClient";
import { byKey, metricValue, type EventMetrics } from "@/lib/metrics";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ owner?: string }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const service = createServiceSupabase();
  const env = getServerEnv();

  const [{ data: events }, { data: profiles }] = await Promise.all([
    service.from("events").select("*").order("created_at", { ascending: false }),
    service.from("profiles").select("id, email, studio_name, display_name"),
  ]);

  // Per-event totals come from Postgres (migration 0014): the JavaScript sums this
  // replaced stopped counting at 1,000 photos and 50,000 analytics rows.
  const { data: metricRows } = (events ?? []).length
    ? await service.rpc("event_metrics", { p_event_ids: (events ?? []).map((e) => e.id) })
    : { data: [] as EventMetrics[] };
  const eventMetrics = byKey((metricRows ?? []) as EventMetrics[], "event_id");

  const ownerMap = new Map(
    (profiles ?? []).map((p) => [
      p.id,
      { email: p.email, name: p.studio_name || p.display_name || p.email },
    ]),
  );


  const rows = (events ?? []).map((e) => {
    const owner = ownerMap.get(e.owner_id);
    const storageBytes = metricValue(eventMetrics, e.id, "storage_bytes");
    return {
      id: e.id,
      title: e.title,
      slug: e.slug,
      event_date: e.event_date,
      created_at: e.created_at,
      status: e.status,
      access_mode: e.access_mode,
      allow_browse: e.allow_browse,
      allow_face_search: e.allow_face_search,
      owner_email: owner?.email ?? "unknown",
      owner_name: owner?.name ?? "Unknown",
      photo_count: metricValue(eventMetrics, e.id, "photo_count"),
      storage_bytes: storageBytes,
      storage_label: formatBytes(storageBytes),
      visits: metricValue(eventMetrics, e.id, "visits"),
      qr_visits: metricValue(eventMetrics, e.id, "qr_visits"),
      unique_guests: metricValue(eventMetrics, e.id, "unique_guests"),
      selfie_searches: metricValue(eventMetrics, e.id, "selfie_searches"),
      downloads: metricValue(eventMetrics, e.id, "downloads"),
    };
  });

  return (
    <AdminEventsClient
      initialEvents={rows}
      eventBaseUrl={env.publicEventBaseUrl}
      initialSearch={params.owner ?? ""}
    />
  );
}
