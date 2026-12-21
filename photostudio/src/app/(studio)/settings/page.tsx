"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Database, Loader2, LogOut } from "lucide-react";
import { formatBytes } from "@/lib/types";

export default function StudioSettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    display_name: "",
    studio_name: "",
    contact_phone: "",
    brand_color: "#0e4332",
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
            brand_color: d.profile.brand_color || "#0e4332",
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
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <div className="flex items-center py-20 text-sm text-[#5d6058]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0e4332]" /> Loading settings…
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
        <h1 className="text-4xl font-bold tracking-tight text-[#1a1d1b]">Studio settings</h1>
        <p className="mt-1 text-sm text-[#5d6058]">{usage.email}</p>
      </div>

      <div className="space-y-3 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6">
        <div className="flex items-center justify-between">
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-[#1a1d1b]">
            <Database className="h-4 w-4 text-[#0e4332]" />
            Storage &amp; quotas
          </h2>
          <span className="text-xs font-medium text-[#0e4332]">{pct}% used</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[#ebe6d9]">
          <div
            className="h-full rounded-full bg-[#0e4332]"
            style={{ width: `${Math.max(pct, usage.storage_used_bytes > 0 ? 2 : 0)}%` }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-[#5d6058]">
          <span>
            Storage: <strong className="text-[#1a1d1b]">{formatBytes(usage.storage_used_bytes)}</strong> / {formatBytes(usage.storage_quota_bytes)}
          </span>
          <span>
            Events: <strong className="text-[#1a1d1b]">{usage.event_count}</strong> / {usage.event_quota}
          </span>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6">
        <h2 className="text-sm font-semibold text-[#1a1d1b]">Branding &amp; contact</h2>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#1a1d1b]">Display name</label>
          <input
            type="text"
            required
            value={form.display_name}
            onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm outline-none focus:border-[#0e4332]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#1a1d1b]">Studio name</label>
          <input
            type="text"
            value={form.studio_name}
            onChange={(e) => setForm({ ...form, studio_name: e.target.value })}
            className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm outline-none focus:border-[#0e4332]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#1a1d1b]">Contact phone (optional)</label>
          <input
            type="text"
            value={form.contact_phone}
            onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
            className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm outline-none focus:border-[#0e4332]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#1a1d1b]">Brand accent color</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={form.brand_color}
              onChange={(e) => setForm({ ...form, brand_color: e.target.value })}
              className="h-9 w-12 cursor-pointer rounded-lg border border-[#d7d2c4] bg-transparent"
            />
            <span className="font-mono text-xs text-[#5d6058]">{form.brand_color}</span>
          </div>
        </div>

        {msg && <p className="text-xs font-medium text-[#0e4332]">{msg}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#0e4332] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#0a3326] disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#0e4332] px-4 py-2 text-sm font-medium text-[#0e4332] transition hover:bg-[#0e4332]/5 lg:hidden"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </form>
    </div>
  );
}
