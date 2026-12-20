import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { deleteR2Objects } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";

const patchSchema = z.object({
  status: z.enum(["resolved", "dismissed"]),
  remove_photo: z.boolean().optional().default(false),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; reportId: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id, reportId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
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

  const { data: report } = await service
    .from("photo_removal_requests")
    .select("*")
    .eq("id", reportId)
    .eq("event_id", id)
    .maybeSingle();

  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  if (parsed.data.status === "resolved" && parsed.data.remove_photo) {
    const { data: photo } = await service
      .from("photos")
      .select("id, original_key, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key")
      .eq("id", report.photo_id)
      .eq("event_id", id)
      .maybeSingle();

    if (photo) {
      if (isR2Configured()) {
        await deleteR2Objects([
          photo.original_key,
          photo.thumb_320_key,
          photo.thumb_640_key,
          photo.thumb_1280_key,
          photo.watermark_key,
        ]).catch(() => undefined);
      }
      // Cascade-deletes face_embeddings as well
      await service
        .from("photos")
        .update({ status: "removed", deleted_at: new Date().toISOString() })
        .eq("id", photo.id);
      await service.from("face_embeddings").delete().eq("photo_id", photo.id);
    }
  }

  await service
    .from("photo_removal_requests")
    .update({ status: parsed.data.status, resolved_at: new Date().toISOString() })
    .eq("id", reportId)
    .eq("event_id", id);

  return NextResponse.json({ ok: true });
}
