import Link from "next/link";
import { requireStudioPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";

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
  let rows: { event_id: string; event_type: string; session_id: string }[] = [];

  if (eventIds.length > 0) {
    const { data } = await service
      .from("analytics_events")
      .select("event_id, event_type, session_id")
      .in("event_id", eventIds)
      .limit(20000);
    rows = data ?? [];
  }

  const totalQr = rows.filter((r) => r.event_type === "qr_visit").length;
  const totalUnique = new Set(rows.map((r) => r.session_id)).size;
  const totalDownloads = rows.filter((r) => r.event_type === "download_request").length;
  const totalSearches = rows.filter((r) => r.event_type === "selfie_attempt").length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Studio analytics</h1>
        <p className="mt-1 text-sm text-[#5c5b55]">
          Aggregate anonymous metrics across all of your events.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "QR-attributed visits", value: totalQr },
          { label: "Est. unique sessions", value: totalUnique },
          { label: "Selfie searches", value: totalSearches },
          { label: "Downloads requested", value: totalDownloads },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-[#e6e2da] bg-white p-5">
            <p className="text-xs text-[#5c5b55]">{s.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e6e2da] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#e6e2da] bg-[#faf9f7] text-xs font-medium text-[#5c5b55]">
            <tr>
              <th className="px-5 py-3">Event</th>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">QR visits</th>
              <th className="px-5 py-3">Downloads</th>
              <th className="px-5 py-3">Searches</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ede6]">
            {(events ?? []).map((ev) => {
              const evRows = rows.filter((r) => r.event_id === ev.id);
              return (
                <tr key={ev.id}>
                  <td className="px-5 py-3 font-medium">{ev.title}</td>
                  <td className="px-5 py-3 text-xs text-[#5c5b55]">{ev.event_date}</td>
                  <td className="px-5 py-3">{evRows.filter((r) => r.event_type === "qr_visit").length}</td>
                  <td className="px-5 py-3">{evRows.filter((r) => r.event_type === "download_request").length}</td>
                  <td className="px-5 py-3">{evRows.filter((r) => r.event_type === "selfie_attempt").length}</td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      href={`/events/${ev.id}?tab=analytics`}
                      className="text-xs font-medium text-[#161614] hover:underline"
                    >
                      View details
                    </Link>
                  </td>
                </tr>
              );
            })}
            {(events ?? []).length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#5c5b55]">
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
