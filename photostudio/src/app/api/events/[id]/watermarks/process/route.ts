import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { drainWatermarkJobs } from "@/lib/watermark";

export const maxDuration = 60;

/**
 * Continue a watermark re-render that the flag flip started. The studio calls this
 * until `remaining` is 0. It exists because there is no scheduler yet: the flip
 * renders the first few photos, this drains the rest while the tab is open.
 */
export async function POST(
  _request: Request,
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

  const result = await drainWatermarkJobs(service, id, 12);
  return NextResponse.json(result);
}
