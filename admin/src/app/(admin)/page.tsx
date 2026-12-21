import Link from "next/link";
import { requireAdminPage, formatBytes } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { AlertTriangle, Download } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  await requireAdminPage();
  const service = createServiceSupabase();

  const [
    { data: profiles },
    { data: events },
    { data: photos },
    { data: jobs },
    { data: analytics },
    { data: recentAudit },
    { count: openReports },
  ] = await Promise.all([
    service.from("profiles").select("id, email, studio_name, display_name, role, status"),
    service.from("events").select("id, title, owner_id, status"),
    service.from("photos").select("id, owner_id, event_id, file_size_bytes, status").neq("status", "removed"),
    service.from("ingest_jobs").select("id, state"),
    service.from("analytics_events").select("event_id, event_type, session_id").limit(50000),
    service.from("audit_logs").select("id, actor_email, action, target_type, created_at").order("created_at", { ascending: false }).limit(8),
    service.from("photo_removal_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);

  const storageBytes = (photos ?? []).reduce((s, p) => s + Number(p.file_size_bytes ?? 0), 0);
  const analyticsList = analytics ?? [];
  const failedJobs = (jobs ?? []).filter((j) => j.state === "failed" || j.state === "dead_letter").length;
  const pendingUsers = (profiles ?? []).filter((p) => p.status === "pending").length;

  const ownerStorage: Record<string, number> = {};
  const ownerPhotos: Record<string, number> = {};
  const eventStorage: Record<string, number> = {};
  const eventPhotos: Record<string, number> = {};
  for (const p of photos ?? []) {
    const size = Number(p.file_size_bytes ?? 0);
    ownerStorage[p.owner_id] = (ownerStorage[p.owner_id] ?? 0) + size;
    ownerPhotos[p.owner_id] = (ownerPhotos[p.owner_id] ?? 0) + 1;
    eventStorage[p.event_id] = (eventStorage[p.event_id] ?? 0) + size;
    eventPhotos[p.event_id] = (eventPhotos[p.event_id] ?? 0) + 1;
  }

  const ownerEvents: Record<string, number> = {};
  const ownerEmailMap = new Map<string, string>();
  const ownerNameMap = new Map<string, string>();
  for (const u of profiles ?? []) {
    ownerEmailMap.set(u.id, u.email);
    ownerNameMap.set(u.id, u.studio_name || u.display_name || u.email);
  }
  for (const ev of events ?? []) {
    ownerEvents[ev.owner_id] = (ownerEvents[ev.owner_id] ?? 0) + 1;
  }

  const eventVisits: Record<string, number> = {};
  const eventDownloads: Record<string, number> = {};
  for (const a of analyticsList) {
    if (a.event_type === "qr_visit" || a.event_type === "page_view") {
      eventVisits[a.event_id] = (eventVisits[a.event_id] ?? 0) + 1;
    } else if (a.event_type === "download_request") {
      eventDownloads[a.event_id] = (eventDownloads[a.event_id] ?? 0) + 1;
    }
  }

  const topUsers = (profiles ?? [])
    .map((u) => ({
      id: u.id,
      name: ownerNameMap.get(u.id) ?? u.email,
      email: u.email,
      events: ownerEvents[u.id] ?? 0,
      photos: ownerPhotos[u.id] ?? 0,
      bytes: ownerStorage[u.id] ?? 0,
    }))
    .sort((a, b) => b.bytes - a.bytes || b.events - a.events)
    .slice(0, 5);

  const topEvents = (events ?? [])
    .map((e) => ({
      id: e.id,
      title: e.title,
      ownerEmail: ownerEmailMap.get(e.owner_id) ?? "unknown",
      photos: eventPhotos[e.id] ?? 0,
      bytes: eventStorage[e.id] ?? 0,
      visits: eventVisits[e.id] ?? 0,
      downloads: eventDownloads[e.id] ?? 0,
    }))
    .sort((a, b) => b.bytes - a.bytes || b.visits - a.visits)
    .slice(0, 5);

  const stats = [
    {
      label: "Photographers",
      value: (profiles ?? []).filter((p) => p.role === "photographer").length,
      hint: `${(profiles ?? []).filter((p) => p.role === "photographer" && p.status === "active").length} active · ${pendingUsers} pending`,
    },
    {
      label: "Events",
      value: (events ?? []).length,
      hint: `${(events ?? []).filter((e) => e.status === "published").length} live · ${(events ?? []).filter((e) => e.status === "archived").length} archived`,
    },
    {
      label: "Photos stored",
      value: (photos ?? []).length,
      hint: formatBytes(storageBytes),
    },
    {
      label: "Est. unique guests",
      value: new Set(analyticsList.map((a) => a.session_id)).size,
      hint: `${analyticsList.filter((a) => a.event_type === "qr_visit").length} QR visits`,
    },
    {
      label: "Selfie searches",
      value: analyticsList.filter((a) => a.event_type === "selfie_attempt").length,
      hint: `${analyticsList.filter((a) => a.event_type === "download_request").length} downloads`,
    },
    {
      label: "Ingest queue",
      value: (jobs ?? []).filter((j) => j.state === "queued" || j.state === "running").length,
      hint: `${failedJobs} failed`,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Platform overview</h1>
          <p className="mt-1 text-sm text-[#5d6058]">
            Global health, accounts, storage, and guest traffic across Everframe.
          </p>
        </div>
        <a
          href="/api/admin/analytics/export"
          className="inline-flex items-center gap-2 rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-4 py-2 text-xs font-medium hover:bg-[#ebe6d9]"
        >
          <Download className="h-3.5 w-3.5" />
          Export aggregate CSV
        </a>
      </div>

      {(failedJobs > 0 || (openReports ?? 0) > 0 || pendingUsers > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#b68436]/30 bg-[#f5ecd8] px-4 py-3 text-xs text-[#6e4d18]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Attention needed: {failedJobs} failed job(s), {openReports ?? 0} open removal report(s),{" "}
            {pendingUsers} pending photographer approval(s).
          </span>
          <Link href="/operations" className="ml-auto font-semibold underline">
            Open operations
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5">
            <p className="text-xs font-medium text-[#5d6058]">{s.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{s.value}</p>
            <p className="mt-1 text-xs text-[#5d6058]">{s.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
          <div className="flex items-center justify-between border-b border-[#d7d2c4] px-5 py-4">
            <h2 className="text-sm font-semibold">Storage by photographer</h2>
            <Link href="/photographers" className="text-xs font-medium text-[#0e4332] hover:underline">
              View all
            </Link>
          </div>
          <div className="divide-y divide-[#e6e1d4]">
            {topUsers.map((u) => {
              const share = Math.min(100, Math.round((u.bytes / Math.max(1, storageBytes)) * 100));
              return (
                <Link
                  key={u.id}
                  href={`/events?owner=${encodeURIComponent(u.email)}`}
                  className="block px-5 py-3 text-xs transition hover:bg-[#f4f1e8]/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#1a1d1b]">{u.name}</p>
                      <p className="truncate text-[#5d6058]">
                        {u.events} event{u.events === 1 ? "" : "s"} · {u.photos} photos
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold text-[#1a1d1b]">
                      {formatBytes(u.bytes)}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#ebe6d9]">
                    <div
                      className="h-full rounded-full bg-[#0e4332]"
                      style={{ width: `${Math.max(share, u.bytes > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </Link>
              );
            })}
            {topUsers.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-[#5d6058]">No users yet.</p>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
          <div className="flex items-center justify-between border-b border-[#d7d2c4] px-5 py-4">
            <h2 className="text-sm font-semibold">Events by storage &amp; traffic</h2>
            <Link href="/events" className="text-xs font-medium text-[#0e4332] hover:underline">
              View all
            </Link>
          </div>
          <div className="divide-y divide-[#e6e1d4]">
            {topEvents.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#1a1d1b]">{e.title}</p>
                  <p className="truncate text-[#5d6058]">{e.ownerEmail}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold text-[#1a1d1b]">{formatBytes(e.bytes)}</p>
                  <p className="text-[#5d6058]">
                    {e.photos} photos · {e.visits} visits · {e.downloads} dl
                  </p>
                </div>
              </div>
            ))}
            {topEvents.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-[#5d6058]">No events yet.</p>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <div className="flex items-center justify-between border-b border-[#d7d2c4] px-5 py-4">
          <h2 className="text-sm font-semibold">Recent audit activity</h2>
          <Link href="/audit" className="text-xs font-medium text-[#1a1d1b] hover:underline">
            View full trail
          </Link>
        </div>
        <div className="divide-y divide-[#e6e1d4]">
          {(recentAudit ?? []).map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
              <div>
                <span className="font-semibold">{log.action}</span>
                <span className="text-[#5d6058]">
                  {" "}on {log.target_type} by {log.actor_email || "system"}
                </span>
              </div>
              <span className="text-[#5d6058]">
                {new Date(log.created_at).toLocaleString()}
              </span>
            </div>
          ))}
          {(recentAudit ?? []).length === 0 && (
            <p className="px-5 py-10 text-center text-xs text-[#5d6058]">
              No audited admin actions recorded yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
