import { requireAdminPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { OperationsClient } from "@/components/OperationsClient";

export const dynamic = "force-dynamic";

export default async function OperationsPage() {
  await requireAdminPage();
  const service = createServiceSupabase();

  const [{ data: jobs }, { data: driveConnections }, { data: reports }] = await Promise.all([
    service
      .from("ingest_jobs")
      .select("id, job_type, source, state, attempts, sanitized_error, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    service
      .from("drive_connections")
      .select("id, event_id, folder_id, status, last_synced_at, last_error")
      .order("updated_at", { ascending: false })
      .limit(100),
    service
      .from("photo_removal_requests")
      .select("id, event_id, photo_id, request_type, reason, status, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return (
    <OperationsClient
      jobs={jobs ?? []}
      driveConnections={driveConnections ?? []}
      reports={reports ?? []}
    />
  );
}
