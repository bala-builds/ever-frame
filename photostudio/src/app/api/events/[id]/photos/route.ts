import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedGetUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status");
  const sourceFilter = url.searchParams.get("source");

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

  let query = service
    .from("photos")
    .select("*")
    .eq("event_id", id)
    .neq("status", "removed")
    .order("created_at", { ascending: false })
    .limit(200);

  if (statusFilter && statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }
  if (sourceFilter && sourceFilter !== "all") {
    query = query.eq("source", sourceFilter);
  }

  const { data: photos, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const r2Ready = isR2Configured();
  const enriched = await Promise.all(
    (photos ?? []).map(async (p) => {
      const thumbKey = p.thumb_640_key || p.thumb_320_key || p.original_key;
      const previewKey = p.thumb_1280_key || p.original_key;
      const thumb_url = r2Ready && thumbKey
        ? await createPresignedGetUrl(thumbKey, { expiresIn: 900 }).catch(() => null)
        : null;
      const preview_url = r2Ready && previewKey
        ? await createPresignedGetUrl(previewKey, { expiresIn: 900 }).catch(() => null)
        : null;
      return { ...p, thumb_url, preview_url };
    }),
  );

  return NextResponse.json({ photos: enriched });
}
