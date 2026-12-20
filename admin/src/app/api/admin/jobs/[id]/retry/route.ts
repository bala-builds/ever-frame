import { NextResponse } from "next/server";
import { requireAdminApi, writeAuditLog } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const service = createServiceSupabase();
  const { data: job, error } = await service
    .from("ingest_jobs")
    .update({ state: "queued", sanitized_error: null })
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  await writeAuditLog({
    admin: auth.admin,
    action: "job.retried",
    targetType: "ingest_job",
    targetId: id,
    reason: "Manual idempotent retry from operations console",
  });

  return NextResponse.json({ job });
}
