import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireStudioPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv, isDriveOAuthConfigured } from "@/lib/env";
import { EventWorkspaceClient } from "@/components/EventWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profile = await requireStudioPage();
  const { id } = await params;
  const service = createServiceSupabase();
  const env = getServerEnv();

  const { data: event } = await service
    .from("events")
    .select("*")
    .eq("id", id)
    .eq("owner_id", profile.id)
    .maybeSingle();

  if (!event) notFound();

  const { data: driveConnection } = await service
    .from("drive_connections")
    .select(
      "folder_url, folder_id, include_nested_folders, status, file_count_discovered, last_synced_at, last_error",
    )
    .eq("event_id", id)
    .maybeSingle();

  const { access_code_hash, ...safeEvent } = event;

  return (
    <Suspense>
      <EventWorkspaceClient
        initialEvent={{ ...safeEvent, has_access_code: Boolean(access_code_hash) }}
        initialDrive={driveConnection ?? null}
        eventBaseUrl={env.publicEventBaseUrl}
        driveOAuthConfigured={isDriveOAuthConfigured()}
      />
    </Suspense>
  );
}
