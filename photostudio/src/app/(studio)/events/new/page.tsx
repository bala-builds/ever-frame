"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";

const steps = ["Details", "Access", "Features", "Media source", "Publish"];

export default function NewEventPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    title: "",
    description: "",
    event_date: today,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    studio_name: "",
    access_mode: "private_code" as "unlisted" | "private_code",
    access_code: "",
    allow_browse: false,
    allow_face_search: false,
    allow_downloads: true,
    watermark_previews: false,
    watermark_downloads: false,
    media_source: "direct" as "direct" | "drive" | "both",
    retention_days: 90,
  });

  function canAdvance() {
    if (step === 0) return form.title.trim().length >= 2 && Boolean(form.event_date);
    if (step === 1 && form.access_mode === "private_code") {
      return form.access_code.trim().length >= 4;
    }
    return true;
  }

  async function handleCreate(publish: boolean) {
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          access_code: form.access_mode === "private_code" ? form.access_code : undefined,
          publish,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create event");
      router.push(`/events/${data.event.id}?tab=qr`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create event");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/events"
        className="inline-flex items-center gap-1.5 text-sm text-[#5c5b55] hover:text-[#161614]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to events
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create new event</h1>
        <p className="mt-1 text-sm text-[#5c5b55]">
          Privacy-first defaults are pre-selected. You can change them anytime.
        </p>
      </div>

      {/* Stepper */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {steps.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => idx < step && setStep(idx)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
              idx === step
                ? "border-[#161614] bg-[#161614] text-white"
                : idx < step
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-[#e6e2da] bg-white text-[#5c5b55]"
            }`}
          >
            <span className="flex h-4 w-4 items-center justify-center rounded-full text-[10px]">
              {idx < step ? <Check className="h-3 w-3" /> : idx + 1}
            </span>
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-[#e6e2da] bg-white p-6 sm:p-8">
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Event details</h2>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Event name</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ananya & Rohan Wedding"
                className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#161614]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Description (optional)</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Welcome message shown on the guest QR landing page"
                className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#161614]"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Event date</label>
                <input
                  type="date"
                  value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                  className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#161614]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Timezone</label>
                <input
                  type="text"
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#161614]"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Studio display name (optional)</label>
              <input
                type="text"
                value={form.studio_name}
                onChange={(e) => setForm({ ...form, studio_name: e.target.value })}
                placeholder="Uses your profile studio name if left blank"
                className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#161614]"
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Guest access mode</h2>
            <p className="text-sm text-[#5c5b55]">
              Unlisted links can be forwarded and are not true private authentication. For sensitive
              events, keep private access code enabled.
            </p>
            <div className="space-y-3">
              {[
                {
                  id: "private_code",
                  title: "Private access code (Recommended)",
                  desc: "Guests must enter the event PIN/code after scanning the QR. Attempts are rate-limited.",
                },
                {
                  id: "unlisted",
                  title: "Unlisted QR link",
                  desc: "Anyone who has the opaque QR link can view enabled options without a code.",
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${
                    form.access_mode === opt.id
                      ? "border-[#161614] bg-[#faf9f7]"
                      : "border-[#e6e2da] hover:bg-[#faf9f7]"
                  }`}
                >
                  <input
                    type="radio"
                    name="access_mode"
                    checked={form.access_mode === opt.id}
                    onChange={() =>
                      setForm({ ...form, access_mode: opt.id as "private_code" | "unlisted" })
                    }
                    className="mt-1"
                  />
                  <div>
                    <p className="text-sm font-medium">{opt.title}</p>
                    <p className="mt-0.5 text-xs text-[#5c5b55]">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>

            {form.access_mode === "private_code" && (
              <div className="pt-2">
                <label className="mb-1.5 block text-sm font-medium">Access code (4–32 chars)</label>
                <input
                  type="text"
                  value={form.access_code}
                  onChange={(e) => setForm({ ...form, access_code: e.target.value })}
                  placeholder="e.g. AR2026"
                  className="w-full rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#161614]"
                />
                <p className="mt-1 text-xs text-[#5c5b55]">
                  Stored as a salted scrypt hash — never saved in plaintext.
                </p>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Gallery & privacy features</h2>
            {[
              {
                key: "allow_browse" as const,
                title: 'Enable "View all photos"',
                desc: "Off by default for privacy. Turn on when guests may browse the full event gallery.",
              },
              {
                key: "allow_face_search" as const,
                title: 'Enable consent-based "Find my photos"',
                desc: "Queues background face-index jobs once Phase 4 inference worker is connected.",
              },
              {
                key: "allow_downloads" as const,
                title: "Allow guest downloads",
                desc: "Issues short-lived signed download URLs for authorized guests.",
              },
              {
                key: "watermark_previews" as const,
                title: "Watermark gallery previews",
                desc: "Generates server-side watermarked 1280px WebP preview derivatives.",
              },
              {
                key: "watermark_downloads" as const,
                title: "Apply watermark to downloads",
                desc: "When enabled, guest downloads serve the watermarked preview instead of the original.",
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-[#e6e2da] p-4 hover:bg-[#faf9f7]"
              >
                <div>
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-0.5 text-xs text-[#5c5b55]">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={form[item.key]}
                  onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-[#161614]"
                />
              </label>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Media source</h2>
            <div className="space-y-3">
              {[
                {
                  id: "direct",
                  title: "Direct upload to Cloudflare R2",
                  desc: "Fastest delivery control. Drag & drop JPEG/PNG/WebP batches straight from your browser.",
                },
                {
                  id: "drive",
                  title: "Google Drive folder sync (Phase 3)",
                  desc: "Link an authorized Drive folder after adding Google OAuth credentials.",
                },
                {
                  id: "both",
                  title: "Both direct upload & Drive",
                  desc: "Use direct upload as fallback alongside Drive auto-import.",
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${
                    form.media_source === opt.id
                      ? "border-[#161614] bg-[#faf9f7]"
                      : "border-[#e6e2da] hover:bg-[#faf9f7]"
                  }`}
                >
                  <input
                    type="radio"
                    name="media_source"
                    checked={form.media_source === opt.id}
                    onChange={() =>
                      setForm({ ...form, media_source: opt.id as "direct" | "drive" | "both" })
                    }
                    className="mt-1"
                  />
                  <div>
                    <p className="text-sm font-medium">{opt.title}</p>
                    <p className="mt-0.5 text-xs text-[#5c5b55]">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-lg font-semibold">Retention & launch</h2>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Event retention (days)</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={form.retention_days}
                onChange={(e) => setForm({ ...form, retention_days: Number(e.target.value) || 90 })}
                className="w-40 rounded-xl border border-[#e6e2da] bg-[#faf9f7] px-3.5 py-2.5 text-sm outline-none focus:border-[#161614]"
              />
              <p className="mt-1 text-xs text-[#5c5b55]">
                Expired events automatically stop serving guest galleries.
              </p>
            </div>

            <div className="rounded-xl bg-[#f3f1ec] p-4 text-sm space-y-1.5">
              <p><strong>Event:</strong> {form.title} ({form.event_date})</p>
              <p><strong>Access:</strong> {form.access_mode === "private_code" ? "Private access code" : "Unlisted QR link"}</p>
              <p><strong>View all photos:</strong> {form.allow_browse ? "Enabled" : "Disabled"}</p>
              <p><strong>Selfie search:</strong> {form.allow_face_search ? "Enabled (consent-based)" : "Disabled"}</p>
              <p><strong>Downloads:</strong> {form.allow_downloads ? (form.watermark_downloads ? "Watermarked" : "Original") : "Disabled"}</p>
            </div>
          </div>
        )}

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#f0ede6] pt-5">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e6e2da] px-4 py-2 text-sm font-medium text-[#161614] hover:bg-[#f3f1ec] disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          {step < steps.length - 1 ? (
            <button
              type="button"
              disabled={!canAdvance()}
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#161614] px-4 py-2 text-sm font-medium text-white hover:bg-[#2d2d2a] disabled:opacity-40"
            >
              Next
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleCreate(false)}
                className="rounded-xl border border-[#e6e2da] px-4 py-2 text-sm font-medium text-[#161614] hover:bg-[#f3f1ec] disabled:opacity-50"
              >
                Save draft
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleCreate(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#161614] px-4 py-2 text-sm font-medium text-white hover:bg-[#2d2d2a] disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Publish & generate QR
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
