import { formatBytes, requireAdminPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { PhotographersClient } from "@/components/PhotographersClient";
import { byKey, metricValue, type OwnerMetrics } from "@/lib/metrics";

export const dynamic = "force-dynamic";

export default async function PhotographersPage() {
  await requireAdminPage();
  const service = createServiceSupabase();

  const { data: profiles } = await service
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  // Per-owner totals come from Postgres (migration 0014). The previous version
  // summed photo and analytics rows here, so every figure stopped at 1,000 rows.
  const { data: ownerRows } = (profiles ?? []).length
    ? await service.rpc("owner_metrics", { p_owner_ids: (profiles ?? []).map((u) => u.id) })
    : { data: [] as OwnerMetrics[] };
  const ownerMetrics = byKey((ownerRows ?? []) as OwnerMetrics[], "owner_id");

  const rows = (profiles ?? []).map((u) => {
    const usedBytes = metricValue(ownerMetrics, u.id, "storage_bytes");
    const quotaBytes = Number(u.storage_quota_bytes ?? 10737418240);
    return {
      ...u,
      event_count: metricValue(ownerMetrics, u.id, "event_count"),
      photo_count: metricValue(ownerMetrics, u.id, "photo_count"),
      storage_used_bytes: usedBytes,
      storage_quota_bytes: quotaBytes,
      storage_used_label: formatBytes(usedBytes),
      storage_quota_label: formatBytes(quotaBytes),
      visits: metricValue(ownerMetrics, u.id, "visits"),
      selfie_searches: metricValue(ownerMetrics, u.id, "selfie_searches"),
      downloads: metricValue(ownerMetrics, u.id, "downloads"),
    };
  });

  return <PhotographersClient initialUsers={rows} />;
}
