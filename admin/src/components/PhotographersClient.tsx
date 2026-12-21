"use client";

import { useState } from "react";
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
  event_count: number;
  storage_used_label: string;
  created_at: string;
}

export function PhotographersClient({ initialUsers }: { initialUsers: PhotographerRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const filtered = initialUsers.filter((u) => {
    const q = search.toLowerCase();
    const matchQ =
      u.email.toLowerCase().includes(q) ||
      u.display_name.toLowerCase().includes(q) ||
      u.studio_name.toLowerCase().includes(q);
    const matchStatus = statusFilter === "all" || u.status === statusFilter;
    return matchQ && matchStatus;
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
          Approve, suspend, adjust quotas, and initiate password resets. Passwords and tokens are never visible.
        </p>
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
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-[#d7d2c4] bg-[#f4f1e8] text-xs font-medium text-[#5d6058]">
            <tr>
              <th className="px-4 py-3">Account</th>
              <th className="px-4 py-3">Role / Status</th>
              <th className="px-4 py-3">Events</th>
              <th className="px-4 py-3">Storage</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6e1d4]">
            {filtered.map((u) => (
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
                  {u.event_count} / {u.event_quota}
                </td>
                <td className="px-4 py-3 text-xs">{u.storage_used_label}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5 text-xs">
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
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-sm text-[#5d6058]">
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
