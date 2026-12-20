import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedGetUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";

export async function GET(
  _req: Request,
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

  const { data: reports, error } = await service
    .from("photo_removal_requests")
    .select("*")
    .eq("event_id", id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const photoIds = [...new Set((reports ?? []).map((r) => r.photo_id))];
  const photoMap = new Map<string, { filename: string; thumbUrl: string | null; status: string }>();

  if (photoIds.length > 0) {
    const { data: photos } = await service
      .from("photos")
      .select("id, original_filename, thumb_320_key, thumb_640_key, status")
      .eq("event_id", id)
      .in("id", photoIds);

    const r2Ready = isR2Configured();
    for (const p of photos ?? []) {
      const key = p.thumb_320_key || p.thumb_640_key;
      const thumbUrl = r2Ready && key
        ? await createPresignedGetUrl(key, { expiresIn: 600 }).catch(() => null)
        : null;
      photoMap.set(p.id, { filename: p.original_filename, thumbUrl, status: p.status });
    }
  }

  const enriched = (reports ?? []).map((r) => {
    const meta = photoMap.get(r.photo_id);
    return {
      ...r,
      photo_filename: meta?.filename ?? "Deleted photo",
      photo_thumb_url: meta?.thumbUrl ?? null,
      photo_status: meta?.status ?? "removed",
    };
  });

  return NextResponse.json({ reports: enriched });
}
