import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const service = createServiceSupabase();

  const { data, error } = await service
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ logs: data ?? [] });
}
