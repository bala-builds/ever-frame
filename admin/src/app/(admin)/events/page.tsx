import { requireAdminPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv } from "@/lib/env";
import { AdminEventsClient } from "@/components/AdminEventsClient";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  await requireAdminPage();
  const service = createServiceSupabase();
  const env = getServerEnv();

  const [{ data: events }, { data: profiles }, { data: photos }] = await Promise.all([
    service.from("events").select("*").order("created_at", { ascending: false }),
    service.from("profiles").select("id, email"),
    service.from("photos").select("event_id").neq("status", "removed"),
  ]);

  const ownerMap = new Map((profiles ?? []).map((p) => [p.id, p.email]));
  const photoCounts: Record<string, number> = {};
  for (const p of photos ?? []) {
    photoCounts[p.event_id] = (photoCounts[p.event_id] ?? 0) + 1;
  }

  const rows = (events ?? []).map((e) => ({
    id: e.id,
    title: e.title,
    slug: e.slug,
    event_date: e.event_date,
    status: e.status,
    access_mode: e.access_mode,
    allow_browse: e.allow_browse,
    allow_face_search: e.allow_face_search,
    owner_email: ownerMap.get(e.owner_id) ?? "unknown",
    photo_count: photoCounts[e.id] ?? 0,
  }));

  return <AdminEventsClient initialEvents={rows} eventBaseUrl={env.publicEventBaseUrl} />;
}
