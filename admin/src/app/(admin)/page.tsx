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
    service.from("profiles").select("id, role, status"),
    service.from("events").select("id, status"),
    service.from("photos").select("id, file_size_bytes, status").neq("status", "removed"),
    service.from("ingest_jobs").select("id, state"),
    service.from("analytics_events").select("event_type, session_id").limit(50000),
    service.from("audit_logs").select("id, actor_email, action, target_type, created_at").order("created_at", { ascending: false }).limit(8),
    service.from("photo_removal_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);

  const storageBytes = (photos ?? []).reduce((s, p) => s + Number(p.file_size_bytes ?? 0), 0);
  const analyticsList = analytics ?? [];
  const failedJobs = (jobs ?? []).filter((j) => j.state === "failed" || j.state === "dead_letter").length;
  const pendingUsers = (profiles ?? []).filter((p) => p.status === "pending").length;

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
