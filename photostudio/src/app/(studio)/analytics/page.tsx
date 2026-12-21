import Link from "next/link";
import { requireStudioPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { byKey, metricValue, type EventMetrics } from "@/lib/metrics";

export const dynamic = "force-dynamic";

export default async function StudioAnalyticsPage() {
  const profile = await requireStudioPage();
  const service = createServiceSupabase();

  const { data: events } = await service
    .from("events")
    .select("id, title, event_date, status")
    .eq("owner_id", profile.id)
    .order("created_at", { ascending: false });

  const eventIds = (events ?? []).map((e) => e.id);

  // This page used to pull up to 20,000 analytics rows and count them in
  // JavaScript: a 20,000-row round trip on every visit, and wrong past the cap.
  // event_metrics (migration 0014) returns one row per event instead.
  const { data: metricRows } = eventIds.length
    ? await service.rpc("event_metrics", { p_event_ids: eventIds })
    : { data: [] as EventMetrics[] };
  const metrics = byKey((metricRows ?? []) as EventMetrics[], "event_id");

  let totalQr = 0;
  let totalUnique = 0;
  let totalDownloads = 0;
  let totalSearches = 0;
  for (const id of eventIds) {
    totalQr += metricValue(metrics, id, "qr_visits");
    totalUnique += metricValue(metrics, id, "unique_guests");
    totalDownloads += metricValue(metrics, id, "downloads");
    totalSearches += metricValue(metrics, id, "selfie_searches");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-4xl font-bold tracking-tight text-[#1a1d1b]">Analytics</h1>
        <p className="mt-1 text-sm text-[#5d6058]">
          Aggregate anonymous metrics across all of your events.
        </p>
      </div>

      {/* Unified divided KPI strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[#d7d2c4] overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] sm:grid-cols-4 sm:divide-y-0">
        {[
          { label: "QR visits", value: totalQr },
          { label: "Est. unique", value: totalUnique },
          { label: "Selfie searches", value: totalSearches },
          { label: "Downloads", value: totalDownloads },
        ].map((s) => (
          <div key={s.label} className="px-5 py-4 sm:py-5">
            <p className="text-xs font-medium text-[#5d6058]">{s.label}</p>
            <p className="mt-1.5 text-3xl font-bold tracking-tight text-[#1a1d1b]">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-[#d7d2c4] bg-[#f4f1e8]/70 text-xs font-medium text-[#5d6058]">
            <tr>
              <th className="px-5 py-3">Event</th>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">QR visits</th>
              <th className="px-5 py-3">Downloads</th>
              <th className="px-5 py-3">Searches</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6e1d4]">
            {(events ?? []).map((ev) => {
              return (
                <tr key={ev.id} className="hover:bg-[#f4f1e8]/50">
                  <td className="px-5 py-3.5 font-medium text-[#1a1d1b]">{ev.title}</td>
                  <td className="px-5 py-3.5 text-xs text-[#5d6058]">{ev.event_date}</td>
                  <td className="px-5 py-3.5">{metricValue(metrics, ev.id, "qr_visits")}</td>
                  <td className="px-5 py-3.5">{metricValue(metrics, ev.id, "downloads")}</td>
                  <td className="px-5 py-3.5">{metricValue(metrics, ev.id, "selfie_searches")}</td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      href={`/events/${ev.id}?tab=analytics`}
                      className="text-xs font-semibold text-[#0e4332] hover:underline"
                    >
                      View details
                    </Link>
                  </td>
                </tr>
              );
            })}
            {(events ?? []).length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#5d6058]">
                  Create an event to start tracking guest activity.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
