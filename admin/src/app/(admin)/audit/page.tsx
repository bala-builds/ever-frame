import { requireAdminPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  await requireAdminPage();
  const service = createServiceSupabase();

  const { data: logs } = await service
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
        <p className="mt-1 text-sm text-[#5a606c]">
          Append-only record of privileged actions. No passwords, tokens, or guest selfies are logged.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#e2e5ea] bg-white">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-[#e2e5ea] bg-[#f6f7f9] font-medium text-[#5a606c]">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Outcome</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef0f3]">
            {(logs ?? []).map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap px-4 py-3 text-[#5a606c]">
                  {new Date(l.created_at).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium">{l.actor_email || "system"}</p>
                  <p className="text-[#5a606c]">{l.actor_role}</p>
                </td>
                <td className="px-4 py-3 font-mono">{l.action}</td>
                <td className="px-4 py-3 font-mono text-[#5a606c]">
                  {l.target_type}:{String(l.target_id).slice(0, 8)}
                </td>
                <td className="px-4 py-3 text-[#5a606c]">{l.reason}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 font-medium capitalize ${
                      l.outcome === "success"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {l.outcome}
                  </span>
                </td>
              </tr>
            ))}
            {(logs ?? []).length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#5a606c]">
                  No audit entries yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
