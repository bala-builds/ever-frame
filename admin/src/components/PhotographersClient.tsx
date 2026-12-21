"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

interface PhotographerRow {
  id: string;
  email: string;
  role: string;
  display_name: string;
  studio_name: string;
  status: string;
  event_quota: number;
  storage_quota_bytes: number;
  storage_used_bytes: number;
  event_count: number;
  photo_count: number;
  storage_used_label: string;
  storage_quota_label: string;
  visits: number;
  selfie_searches: number;
  downloads: number;
  created_at: string;
}

function formatTotalBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function PhotographersClient({ initialUsers }: { initialUsers: PhotographerRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"storage" | "events" | "visits" | "newest">("storage");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const totalStorage = initialUsers.reduce((sum, u) => sum + u.storage_used_bytes, 0);
  const totalEvents = initialUsers.reduce((sum, u) => sum + u.event_count, 0);
  const totalPhotos = initialUsers.reduce((sum, u) => sum + u.photo_count, 0);

  const filtered = initialUsers
    .filter((u) => {
      const q = search.toLowerCase();
      const matchQ =
        u.email.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q) ||
        u.studio_name.toLowerCase().includes(q);
      const matchStatus = statusFilter === "all" || u.status === statusFilter;
      return matchQ && matchStatus;
    })
    .sort((a, b) => {
      if (sortBy === "storage") return b.storage_used_bytes - a.storage_used_bytes;
      if (sortBy === "events") return b.event_count - a.event_count;
      if (sortBy === "visits") return b.visits - a.visits;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  async function mutateUser(id: string, body: Record<string, unknown>, label: string) {
    setBusyId(id);
    setMessage("");
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      setMessage(label);
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Photographers</h1>
        <p className="mt-1 text-sm text-[#5d6058]">
          Track per-user storage, events, and traffic. Approve, suspend, or initiate password resets.
        </p>
      </div>

      <div className="grid grid-cols-3 divide-x divide-[#d7d2c4] rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-[#5d6058]">Total storage used</p>
          <p className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
            {formatTotalBytes(totalStorage)}
          </p>
        </div>
        <div className="px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-[#5d6058]">Total events</p>
          <p className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{totalEvents}</p>
        </div>
        <div className="px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-xs font-medium text-[#5d6058]">Total photos</p>
          <p className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{totalPhotos}</p>
        </div>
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
            placeholder="Search email, name, or studio…"
            className="w-full rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] py-2 pl-9 pr-3 text-sm outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-2 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="pending">Pending</option>
          <option value="suspended">Suspended</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-2 text-sm"
        >
          <option value="storage">Sort: Most storage</option>
          <option value="events">Sort: Most events</option>
          <option value="visits">Sort: Most visits</option>
          <option value="newest">Sort: Newest</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-[#d7d2c4] bg-[#f4f1e8] text-xs font-medium text-[#5d6058]">
            <tr>
              <th className="px-4 py-3">Account</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Storage used</th>
              <th className="px-4 py-3">Events / Photos</th>
              <th className="px-4 py-3">Analytics</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6e1d4]">
            {filtered.map((u) => {
              const pct = Math.min(
                100,
                Math.round((u.storage_used_bytes / Math.max(1, u.storage_quota_bytes)) * 100),
              );
              return (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">{u.studio_name || u.display_name || "Unnamed"}</p>
                    <p className="text-xs text-[#5d6058]">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className="mr-1.5 rounded bg-[#ebe6d9] px-2 py-0.5 font-medium capitalize">
                      {u.role}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium capitalize ${
                        u.status === "active"
                          ? "bg-[#e7efe9] text-[#0e4332]"
                          : u.status === "pending"
                            ? "bg-[#f5ecd8] text-[#7a5414]"
                            : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="w-36 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#1a1d1b]">{u.storage_used_label}</span>
                        <span className="text-[#5d6058]">{pct}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#ebe6d9]">
                        <div
                          className="h-full rounded-full bg-[#0e4332]"
                          style={{ width: `${Math.max(pct, u.storage_used_bytes > 0 ? 3 : 0)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#5d6058]">of {u.storage_quota_label}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-[#1a1d1b]">
                      {u.event_count} event{u.event_count === 1 ? "" : "s"}
                    </p>
                    <p className="text-[#5d6058]">{u.photo_count} photos</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5d6058]">
                    <p>{u.visits} visits</p>
                    <p>
                      {u.selfie_searches} searches · {u.downloads} dl
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-1.5 text-xs">
                      <Link
                        href={`/events?owner=${encodeURIComponent(u.email)}`}
                        className="rounded-lg border border-[#d7d2c4] px-2.5 py-1 font-medium hover:bg-[#ebe6d9]"
                      >
                        Events
                      </Link>
                      {u.status === "pending" && (
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => mutateUser(u.id, { status: "active" }, `Approved ${u.email}`)}
                          className="rounded-lg bg-[#0e4332] px-2.5 py-1 font-medium text-white hover:bg-[#0a3326]"
                        >
                          Approve
                        </button>
                      )}
                      {u.status !== "suspended" && u.role !== "admin" && (
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => {
                            if (!confirm(`Suspend ${u.email}?`)) return;
                            const hideEvents = confirm("Also unpublish their live guest event pages?");
                            mutateUser(
                              u.id,
                              { status: "suspended", suspend_hide_events: hideEvents },
                              `Suspended ${u.email}`,
                            );
                          }}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-medium text-rose-700"
                        >
                          Suspend
                        </button>
                      )}
                      {u.status === "suspended" && (
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => mutateUser(u.id, { status: "active" }, `Reactivated ${u.email}`)}
                          className="rounded-lg border border-[#0e4332]/20 bg-[#e7efe9] px-2.5 py-1 font-medium text-[#0e4332]"
                        >
                          Reactivate
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() =>
                          mutateUser(
                            u.id,
                            { send_password_reset: true },
                            `Password reset sent to ${u.email}`,
                          )
                        }
                        className="rounded-lg border border-[#d7d2c4] px-2.5 py-1 font-medium hover:bg-[#ebe6d9]"
                      >
                        Reset PW
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#5d6058]">
                  No matching accounts found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
