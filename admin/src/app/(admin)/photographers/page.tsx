import { formatBytes, requireAdminPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { PhotographersClient } from "@/components/PhotographersClient";

export const dynamic = "force-dynamic";

export default async function PhotographersPage() {
  await requireAdminPage();
  const service = createServiceSupabase();

  const [{ data: profiles }, { data: events }, { data: photos }] = await Promise.all([
    service.from("profiles").select("*").order("created_at", { ascending: false }),
    service.from("events").select("owner_id"),
    service.from("photos").select("owner_id, file_size_bytes").neq("status", "removed"),
  ]);

  const eventCounts: Record<string, number> = {};
  for (const e of events ?? []) {
    eventCounts[e.owner_id] = (eventCounts[e.owner_id] ?? 0) + 1;
  }

  const storageByOwner: Record<string, number> = {};
  for (const p of photos ?? []) {
    storageByOwner[p.owner_id] = (storageByOwner[p.owner_id] ?? 0) + Number(p.file_size_bytes ?? 0);
  }

  const rows = (profiles ?? []).map((u) => ({
    ...u,
    event_count: eventCounts[u.id] ?? 0,
    storage_used_label: `${formatBytes(storageByOwner[u.id] ?? 0)} / ${formatBytes(u.storage_quota_bytes)}`,
  }));

  return <PhotographersClient initialUsers={rows} />;
}
