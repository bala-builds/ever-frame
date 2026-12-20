import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi, writeAuditLog } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";

const settingsSchema = z.object({
  platform_name: z.string().trim().min(1).max(80).optional(),
  require_photographer_approval: z.boolean().optional(),
  default_retention_days: z.number().int().min(1).max(3650).optional(),
  default_event_quota: z.number().int().min(1).max(10000).optional(),
  default_storage_quota_bytes: z.number().int().min(104857600).optional(),
  max_upload_mb: z.number().int().min(1).max(100).optional(),
  enable_face_search: z.boolean().optional(),
  enable_drive_sync: z.boolean().optional(),
  calibration_version: z.string().trim().min(1).max(80).optional(),
  face_match_threshold: z.number().min(0.2).max(0.95).optional(),
});

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const service = createServiceSupabase();

  const { data, error } = await service.from("platform_settings").select("*").eq("id", 1).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ settings: data });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings", details: parsed.error.flatten() }, { status: 400 });
  }

  const service = createServiceSupabase();
  const { data, error } = await service
    .from("platform_settings")
    .update(parsed.data)
    .eq("id", 1)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    admin: auth.admin,
    action: "settings.updated",
    targetType: "platform_settings",
    targetId: "1",
    reason: `Updated keys: ${Object.keys(parsed.data).join(", ")}`,
    metadata: parsed.data,
  });

  return NextResponse.json({ settings: data });
}
