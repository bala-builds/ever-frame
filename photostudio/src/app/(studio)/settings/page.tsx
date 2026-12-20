"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { formatBytes } from "@/lib/types";

export default function StudioSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    display_name: "",
    studio_name: "",
    contact_phone: "",
    brand_color: "#161614",
  });
  const [usage, setUsage] = useState({
    event_count: 0,
    event_quota: 25,
    storage_used_bytes: 0,
    storage_quota_bytes: 10737418240,
    email: "",
  });

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((d) => {
        if (d.profile) {
          setForm({
            display_name: d.profile.display_name || "",
            studio_name: d.profile.studio_name || "",
            contact_phone: d.profile.contact_phone || "",
            brand_color: d.profile.brand_color || "#161614",
          });
          setUsage({
            event_count: d.usage?.event_count ?? 0,
            event_quota: d.profile.event_quota ?? 25,
            storage_used_bytes: d.usage?.storage_used_bytes ?? 0,
            storage_quota_bytes: d.profile.storage_quota_bytes ?? 10737418240,
            email: d.profile.email || "",
          });
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setMsg("Studio profile updated.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center py-20 text-sm text-[#5c5b55]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading settings…
      </div>
    );
  }

  const pct = Math.min(
    100,
    Math.round((usage.storage_used_bytes / Math.max(1, usage.storage_quota_bytes)) * 100),
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Studio settings</h1>
        <p className="mt-1 text-sm text-[#5c5b55]">{usage.email}</p>
      </div>

      <div className="rounded-2xl border border-[#e6e2da] bg-white p-6 space-y-3">
        <h2 className="text-sm font-semibold">Quota usage</h2>
        <div className="grid gap-4 sm:grid-cols-2 text-xs text-[#5c5b55]">
          <div>
            <p>Events: <strong className="text-[#161614]">{usage.event_count}</strong> / {usage.event_quota}</p>
          </div>
          <div>
            <p>
              Storage: <strong className="text-[#161614]">{formatBytes(usage.storage_used_bytes)}</strong> / {formatBytes(usage.storage_quota_bytes)}
            </p>
            <div className="mt-1.5 h-2 rounded-full bg-[#f3f1ec] overflow-hidden">
              <div className="h-full rounded-full bg-[#161614]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[#e6e2da] bg-white p-6">
        <h2 className="text-sm font-semibold">Branding & contact</h2>
        <div>
          <label className="mb-1 block text-xs font-medium">Display name</label>
          <input
            type="text"
            required
            value={form.display_name}
            onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Studio name</label>
          <input
            type="text"
            value={form.studio_name}
            onChange={(e) => setForm({ ...form, studio_name: e.target.value })}
            className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Contact phone (optional)</label>
          <input
            type="text"
            value={form.contact_phone}
            onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
            className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Brand accent color</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={form.brand_color}
              onChange={(e) => setForm({ ...form, brand_color: e.target.value })}
              className="h-9 w-12 cursor-pointer rounded border border-[#e6e2da]"
            />
            <span className="font-mono text-xs text-[#5c5b55]">{form.brand_color}</span>
          </div>
        </div>

        {msg && <p className="text-xs text-emerald-700">{msg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#161614] px-4 py-2 text-sm font-medium text-white hover:bg-[#2d2d2a] disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </form>
    </div>
  );
}
