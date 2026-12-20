import { NextResponse } from "next/server";
import { csvEscape, requireAdminApi, writeAuditLog } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  const service = createServiceSupabase();
  const { data: rows } = await service
    .from("analytics_events")
    .select("created_at, event_id, event_type, source_attribution")
    .order("created_at", { ascending: false })
    .limit(50000);

  const lines = [
    ["timestamp", "event_id", "event_type", "source_attribution"].join(","),
    ...(rows ?? []).map((r) =>
      [r.created_at, r.event_id, r.event_type, r.source_attribution].map(csvEscape).join(","),
    ),
  ];

  await writeAuditLog({
    admin: auth.admin,
    action: "analytics.exported_csv",
    targetType: "analytics_events",
    targetId: "global",
    reason: `Exported ${(rows ?? []).length} anonymous rows`,
  });

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="everframe-aggregate-analytics.csv"',
      "Cache-Control": "no-store",
    },
  });
}
