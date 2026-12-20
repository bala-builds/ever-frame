import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionProfile } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";

const updateProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(100).optional(),
  studio_name: z.string().trim().max(120).optional(),
  contact_phone: z.string().trim().max(40).optional(),
  brand_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export async function GET() {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const service = createServiceSupabase();
  const [{ count: eventCount }, { data: photos }] = await Promise.all([
    service
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", profile.id),
    service
      .from("photos")
      .select("file_size_bytes")
      .eq("owner_id", profile.id)
      .neq("status", "removed"),
  ]);

  const storageUsedBytes = (photos ?? []).reduce(
    (sum, p) => sum + Number(p.file_size_bytes ?? 0),
    0,
  );

  return NextResponse.json({
    profile,
    usage: {
      event_count: eventCount ?? 0,
      storage_used_bytes: storageUsedBytes,
    },
  });
}

export async function PATCH(request: Request) {
  const profile = await getSessionProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (profile.status === "suspended") {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile data", details: parsed.error.flatten() }, { status: 400 });
  }

  const service = createServiceSupabase();
  const { data, error } = await service
    .from("profiles")
    .update(parsed.data)
    .eq("id", profile.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ profile: data });
}
