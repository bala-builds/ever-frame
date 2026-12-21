"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

interface AdminEventRow {
  id: string;
  title: string;
  slug: string;
  event_date: string;
  created_at: string;
  status: string;
  access_mode: string;
  allow_browse: boolean;
  allow_face_search: boolean;
  owner_email: string;
  owner_name: string;
  photo_count: number;
  storage_bytes: number;
  storage_label: string;
  visits: number;
  qr_visits: number;
  unique_guests: number;
  selfie_searches: number;
  downloads: number;
}

function formatTotalBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function AdminEventsClient({
  initialEvents,
  eventBaseUrl,
  initialSearch = "",
}: {
  initialEvents: AdminEventRow[];
  eventBaseUrl: string;
  initialSearch?: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [sortBy, setSortBy] = useState<"newest" | "storage" | "photos" | "visits" | "downloads">(
    "newest",
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const filtered = initialEvents
    .filter((e) => {
      const q = search.toLowerCase();
      return (
        e.title.toLowerCase().includes(q) ||
        e.owner_email.toLowerCase().includes(q) ||
        e.owner_name.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === "storage") return b.storage_bytes - a.storage_bytes;
      if (sortBy === "photos") return b.photo_count - a.photo_count;
      if (sortBy === "visits") return b.visits - a.visits;
      if (sortBy === "downloads") return b.downloads - a.downloads;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const sumStorage = filtered.reduce((s, e) => s + e.storage_bytes, 0);
  const sumPhotos = filtered.reduce((s, e) => s + e.photo_count, 0);
  const sumVisits = filtered.reduce((s, e) => s + e.visits, 0);
  const sumSearches = filtered.reduce((s, e) => s + e.selfie_searches, 0);
  const sumDownloads = filtered.reduce((s, e) => s + e.downloads, 0);

  async function moderate(id: string, body: Record<string, unknown>, label: string) {
    setBusyId(id);
    setMessage("");
    try {
      const res = await fetch(`/api/admin/events/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setMessage(label);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteEvent(id: string, title: string) {
    const reason = prompt(`Enter audit reason to PERMANENTLY delete "${title}" and its R2 media:`);
    if (reason === null) return;
    setBusyId(id);
    try {
      const res = await fetch(
        `/api/admin/events/${id}?reason=${encodeURIComponent(reason || "Admin permanent deletion")}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Delete failed");
      setMessage(`Permanently deleted "${title}".`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Events, storage &amp; analytics</h1>
        <p className="mt-1 text-sm text-[#5d6058]">
          Inspect storage usage and guest traffic per event, moderate visibility, or purge events. All actions are audited.
        </p>
      </div>

      <div className="grid grid-cols-2 divide-x divide-y divide-[#d7d2c4] overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] sm:grid-cols-5 sm:divide-y-0">
        {[
          { label: "Events", value: filtered.length },
          { label: "Storage used", value: formatTotalBytes(sumStorage) },
          { label: "Photos", value: sumPhotos },
          { label: "Visits", value: sumVisits },
          { label: "Searches / DL", value: `${sumSearches} / ${sumDownloads}` },
        ].map((item) => (
          <div key={item.label} className="px-4 py-3.5">
            <p className="text-xs font-medium text-[#5d6058]">{item.label}</p>
            <p className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">{item.value}</p>
          </div>
        ))}
      </div>

      {message && (
        <div className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-4 py-2.5 text-xs font-medium">
          {message}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d6058]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search event title, studio, or owner email…"
            className="w-full rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] py-2 pl-9 pr-3 text-sm outline-none"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-2 text-sm"
        >
          <option value="newest">Sort: Newest</option>
          <option value="storage">Sort: Most storage</option>
          <option value="photos">Sort: Most photos</option>
          <option value="visits">Sort: Most visits</option>
          <option value="downloads">Sort: Most downloads</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="border-b border-[#d7d2c4] bg-[#f4f1e8] text-xs font-medium text-[#5d6058]">
            <tr>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Storage / Photos</th>
              <th className="px-4 py-3">Analytics</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6e1d4]">
            {filtered.map((ev) => (
              <tr key={ev.id}>
                <td className="px-4 py-3">
                  <p className="font-medium">{ev.title}</p>
                  <p className="text-xs text-[#5d6058]">
                    {ev.event_date} · {ev.access_mode === "private_code" ? "Private code" : "Unlisted"}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs">
                  <p className="font-medium text-[#1a1d1b]">{ev.owner_name}</p>
                  <p className="text-[#5d6058]">{ev.owner_email}</p>
                </td>
                <td className="px-4 py-3 text-xs">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-medium capitalize ${
                      ev.status === "published"
                        ? "bg-[#e7efe9] text-[#0e4332]"
                        : ev.status === "unpublished"
                          ? "bg-[#f5ecd8] text-[#7a5414]"
                          : "bg-[#ebe6d9] text-[#4c4f48]"
                    }`}
                  >
                    {ev.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs">
                  <p className="font-semibold text-[#1a1d1b]">{ev.storage_label}</p>
                  <p className="text-[#5d6058]">{ev.photo_count} photos</p>
                </td>
                <td className="px-4 py-3 text-xs text-[#5d6058]">
                  <p className="text-[#1a1d1b]">
                    {ev.visits} visits{" "}
                    <span className="text-[#5d6058]">
                      ({ev.unique_guests} unique · {ev.qr_visits} QR)
                    </span>
                  </p>
                  <p>
                    {ev.selfie_searches} searches · {ev.downloads} downloads
                  </p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5 text-xs">
                    {ev.status === "published" ? (
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() =>
                          moderate(ev.id, { status: "unpublished" }, `Unpublished "${ev.title}"`)
                        }
                        className="rounded-lg border border-[#b68436]/30 bg-[#f5ecd8] px-2.5 py-1 font-medium text-[#7a5414]"
                      >
                        Unpublish
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() =>
                          moderate(ev.id, { status: "published" }, `Published "${ev.title}"`)
                        }
                        className="rounded-lg border border-[#0e4332]/20 bg-[#e7efe9] px-2.5 py-1 font-medium text-[#0e4332]"
                      >
                        Publish
                      </button>
                    )}
                    <a
                      href={`${eventBaseUrl.replace(/\/$/, "")}/e/${ev.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-[#d7d2c4] px-2.5 py-1 font-medium hover:bg-[#ebe6d9]"
                    >
                      Open
                    </a>
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => deleteEvent(ev.id, ev.title)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-medium text-rose-700"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#5d6058]">
                  No events found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
