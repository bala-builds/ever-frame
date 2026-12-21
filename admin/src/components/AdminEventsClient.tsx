"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

interface AdminEventRow {
  id: string;
  title: string;
  slug: string;
  event_date: string;
  status: string;
  access_mode: string;
  allow_browse: boolean;
  allow_face_search: boolean;
  owner_email: string;
  photo_count: number;
}

export function AdminEventsClient({
  initialEvents,
  eventBaseUrl,
}: {
  initialEvents: AdminEventRow[];
  eventBaseUrl: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const filtered = initialEvents.filter(
    (e) =>
      e.title.toLowerCase().includes(search.toLowerCase()) ||
      e.owner_email.toLowerCase().includes(search.toLowerCase()),
  );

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
        <h1 className="text-2xl font-semibold tracking-tight">Events & media</h1>
        <p className="mt-1 text-sm text-[#5d6058]">
          Moderate event visibility, revoke access immediately, or permanently purge events. All actions are audited.
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-4 py-2.5 text-xs font-medium">
          {message}
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d6058]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search event title or owner email…"
          className="w-full rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] py-2 pl-9 pr-3 text-sm outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-[#d7d2c4] bg-[#f4f1e8] text-xs font-medium text-[#5d6058]">
            <tr>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Photos</th>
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
                <td className="px-4 py-3 text-xs text-[#5d6058]">{ev.owner_email}</td>
                <td className="px-4 py-3 text-xs">
                  <span className="rounded-full bg-[#ebe6d9] px-2.5 py-0.5 font-medium capitalize">
                    {ev.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs">{ev.photo_count}</td>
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
                <td colSpan={5} className="px-4 py-12 text-center text-sm text-[#5d6058]">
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
