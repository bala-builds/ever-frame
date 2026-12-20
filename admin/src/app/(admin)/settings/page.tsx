"use client";

import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    platform_name: "Everframe",
    require_photographer_approval: false,
    default_retention_days: 90,
    default_event_quota: 25,
    max_upload_mb: 25,
    enable_drive_sync: false,
    enable_face_search: false,
    calibration_version: "arcface-mbf-w600k-v1",
    face_match_threshold: 0.4,
  });

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) setForm((prev) => ({ ...prev, ...d.settings }));
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setMsg("Platform settings saved and audited.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center py-20 text-sm text-[#5a606c]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading settings…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Platform settings</h1>
          <p className="mt-1 text-sm text-[#5a606c]">Global defaults, quotas, and feature flags.</p>
        </div>
        <a
          href="/api/admin/analytics/export"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#e2e5ea] bg-white px-3.5 py-2 text-xs font-medium hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </a>
      </div>

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[#e2e5ea] bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">Platform name</label>
            <input
              value={form.platform_name}
              onChange={(e) => setForm({ ...form, platform_name: e.target.value })}
              className="w-full rounded-xl border border-[#e2e5ea] bg-[#f6f7f9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Calibration version</label>
            <input
              value={form.calibration_version}
              onChange={(e) => setForm({ ...form, calibration_version: e.target.value })}
              className="w-full rounded-xl border border-[#e2e5ea] bg-[#f6f7f9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Default retention (days)</label>
            <input
              type="number"
              value={form.default_retention_days}
              onChange={(e) => setForm({ ...form, default_retention_days: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#e2e5ea] bg-[#f6f7f9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Default event quota</label>
            <input
              type="number"
              value={form.default_event_quota}
              onChange={(e) => setForm({ ...form, default_event_quota: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#e2e5ea] bg-[#f6f7f9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Max upload size (MB)</label>
            <input
              type="number"
              value={form.max_upload_mb}
              onChange={(e) => setForm({ ...form, max_upload_mb: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#e2e5ea] bg-[#f6f7f9] px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2 rounded-xl border border-[#e2e5ea] bg-[#f6f7f9] p-4">
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium">Face match similarity threshold (live)</label>
              <span className="font-mono font-semibold text-[#111318]">
                {Number(form.face_match_threshold ?? 0.4).toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={0.9}
              step={0.01}
              value={Number(form.face_match_threshold ?? 0.4)}
              onChange={(e) =>
                setForm({ ...form, face_match_threshold: Number(e.target.value) })
              }
              className="mt-2.5 w-full accent-[#0f1115]"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[#5a606c]">
              <span>0.25 · Looser (more matches, more false positives)</span>
              <span>0.90 · Stricter (fewer, higher-confidence)</span>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-2">
          {[
            { key: "require_photographer_approval" as const, label: "Require admin approval for new photographers" },
            { key: "enable_drive_sync" as const, label: "Feature flag: Google Drive auto-sync (Phase 3)" },
            { key: "enable_face_search" as const, label: "Feature flag: Consent-based face search (Phase 4)" },
          ].map((item) => (
            <label key={item.key} className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={form[item.key]}
                onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                className="h-4 w-4 accent-[#0f1115]"
              />
              {item.label}
            </label>
          ))}
        </div>

        {msg && <p className="text-xs font-medium text-emerald-700">{msg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#0f1115] px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save platform settings"}
        </button>
      </form>
    </div>
  );
}
