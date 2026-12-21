import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi, writeAuditLog } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { deleteR2Objects } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";

const patchEventSchema = z.object({
  status: z.enum(["draft", "published", "unpublished", "archived"]).optional(),
  allow_browse: z.boolean().optional(),
  allow_face_search: z.boolean().optional(),
  allow_downloads: z.boolean().optional(),
  reason: z.string().trim().max(300).optional().default(""),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = patchEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  const service = createServiceSupabase();
  const { data: existing } = await service.from("events").select("*").eq("id", id).maybeSingle();
  if (!existing) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const updates: Record<string, unknown> = {};
  if (parsed.data.status !== undefined) {
    updates.status = parsed.data.status;
    if (parsed.data.status === "unpublished" || parsed.data.status === "archived") {
      updates.access_version = existing.access_version + 1;
    }
  }
  if (parsed.data.allow_browse !== undefined) updates.allow_browse = parsed.data.allow_browse;
  if (parsed.data.allow_face_search !== undefined) updates.allow_face_search = parsed.data.allow_face_search;
  if (parsed.data.allow_downloads !== undefined) updates.allow_downloads = parsed.data.allow_downloads;

  const { data: updated, error } = await service
    .from("events")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    admin: auth.admin,
    action: "event.moderated",
    targetType: "event",
    targetId: id,
    reason: parsed.data.reason || `Updated: ${Object.keys(updates).join(", ")}`,
    metadata: updates,
  });

  const { access_code_hash, ...safe } = updated;
  return NextResponse.json({ event: { ...safe, has_access_code: Boolean(access_code_hash) } });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi({ requireAal2: true });
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;
  const reason = new URL(request.url).searchParams.get("reason") || "Permanent admin deletion";

  const service = createServiceSupabase();
  const { data: photos } = await service
    .from("photos")
    .select("original_key, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key")
    .eq("event_id", id);

  if (isR2Configured() && photos && photos.length > 0) {
    const keys = photos.flatMap((p) => [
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

  const { error } = await service.from("events").delete().eq("id", id);
  await writeAuditLog({
    admin: auth.admin,
    action: "event.deleted_permanently",
    targetType: "event",
    targetId: id,
    reason,
    outcome: error ? "failed" : "success",
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
