import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { isDriveOAuthConfigured, isR2Configured } from "@/lib/env";
import { decryptSecret } from "@/lib/security";
import { deleteR2Objects } from "@/lib/r2";
import {
  extractDriveFolderId,
  refreshDriveAccessToken,
  stopWatchChannel,
} from "@/lib/drive";

const driveSchema = z.object({
  folder_url: z.string().trim().min(5).max(500),
  include_nested_folders: z.boolean().default(false),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = driveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid Google Drive folder URL" }, { status: 400 });
  }

  const folderId = extractDriveFolderId(parsed.data.folder_url);
  if (!folderId) {
    return NextResponse.json(
      {
        error:
          "Could not extract a Drive folder ID. Paste a link like https://drive.google.com/drive/folders/...",
      },
      { status: 400 },
    );
  }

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

  const { data: existing } = await service
    .from("drive_connections")
    .select("folder_id, encrypted_refresh_token, status")
    .eq("event_id", id)
    .maybeSingle();

  const sameAuthorizedFolder =
    existing &&
    existing.folder_id === folderId &&
    Boolean(existing.encrypted_refresh_token) &&
    existing.status !== "disconnected" &&
    existing.status !== "expired";

  const oauthReady = isDriveOAuthConfigured();
  const { data: connection, error } = await service
    .from("drive_connections")
    .upsert(
      {
        event_id: id,
        folder_url: parsed.data.folder_url,
        folder_id: folderId,
        include_nested_folders: parsed.data.include_nested_folders,
        status: sameAuthorizedFolder ? existing.status : "pending_oauth",
        // Clear cursor if switching to a different folder
        ...(existing && existing.folder_id !== folderId ? { change_page_token: null } : {}),
        last_error: oauthReady
          ? null
          : "Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env",
      },
      { onConflict: "event_id" },
    )
    .select(
      "id, event_id, folder_url, folder_id, include_nested_folders, status, file_count_discovered, last_synced_at, next_reconcile_at, last_error",
    )
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ connection, oauth_configured: oauthReady });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const removeImported =
    new URL(request.url).searchParams.get("remove_imported") === "true";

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

  const { data: conn } = await service
    .from("drive_connections")
    .select("encrypted_refresh_token, watch_channel_id, watch_resource_id")
    .eq("event_id", id)
    .maybeSingle();

  // Best-effort stop push watch channel
  if (conn?.encrypted_refresh_token && conn.watch_channel_id && conn.watch_resource_id) {
    try {
      const rt = decryptSecret(conn.encrypted_refresh_token);
      const at = await refreshDriveAccessToken(rt);
      await stopWatchChannel(at, conn.watch_channel_id, conn.watch_resource_id);
    } catch {
      // Ignore revoke errors
    }
  }

  if (removeImported) {
    const { data: drivePhotos } = await service
      .from("photos")
      .select("id, original_key, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key")
      .eq("event_id", id)
      .eq("source", "drive");

    if (isR2Configured() && drivePhotos && drivePhotos.length > 0) {
      const keys = drivePhotos.flatMap((p) => [
        p.original_key,
        p.thumb_320_key,
        p.thumb_640_key,
        p.thumb_1280_key,
        p.watermark_key,
      ]);
      for (let i = 0; i < keys.length; i += 900) {
        await deleteR2Objects(keys.slice(i, i + 900)).catch(() => undefined);
      }
    }

    await service.from("photos").delete().eq("event_id", id).eq("source", "drive");
  }

  await service
    .from("drive_connections")
    .update({
      status: "disconnected",
      encrypted_refresh_token: null,
      change_page_token: null,
      watch_channel_id: null,
      watch_resource_id: null,
      watch_expires_at: null,
      last_error: null,
    })
    .eq("event_id", id);

  return NextResponse.json({ disconnected: true, removed_imported: removeImported });
}
