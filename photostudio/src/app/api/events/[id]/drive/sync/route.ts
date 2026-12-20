import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { syncEventDrive } from "@/lib/drive";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const mode = body?.mode === "delta" ? "delta" : "manual";

  try {
    const summary = await syncEventDrive(id, mode);
    const { data: connection } = await service
      .from("drive_connections")
      .select(
        "id, event_id, folder_url, folder_id, include_nested_folders, status, file_count_discovered, last_synced_at, next_reconcile_at, last_error",
      )
      .eq("event_id", id)
      .maybeSingle();

    return NextResponse.json({ summary, connection });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 500 },
    );
  }
}
