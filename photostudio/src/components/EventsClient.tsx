"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, ExternalLink, Image as ImageIcon, Plus, QrCode, Search, Users } from "lucide-react";

interface EventListItem {
  id: string;
  slug: string;
  qr_token: string;
  title: string;
  event_date: string;
  status: string;
  access_mode: string;
  allow_browse: boolean;
  allow_face_search: boolean;
  photo_count: number;
  visit_count: number;
}

const statusColors: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-700 border-emerald-200",
  draft: "bg-stone-100 text-stone-700 border-stone-200",
  unpublished: "bg-amber-50 text-amber-800 border-amber-200",
  archived: "bg-rose-50 text-rose-700 border-rose-200",
};

export function EventsClient({
  initialEvents,
  eventBaseUrl,
}: {
  initialEvents: EventListItem[];
  eventBaseUrl: string;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filtered = initialEvents.filter((ev) => {
    const matchesSearch = ev.title.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || ev.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalPhotos = initialEvents.reduce((sum, e) => sum + e.photo_count, 0);
  const totalVisits = initialEvents.reduce((sum, e) => sum + e.visit_count, 0);
  const liveCount = initialEvents.filter((e) => e.status === "published").length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Events</h1>
          <p className="mt-1 text-sm text-[#5c5b55]">
            Manage galleries, QR codes, direct uploads, and guest access controls.
          </p>
        </div>
        <Link
          href="/events/new"
          className="inline-flex items-center gap-2 rounded-xl bg-[#161614] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2d2d2a]"
        >
          <Plus className="h-4 w-4" />
          Create event
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Live events", value: liveCount, total: `${initialEvents.length} total` },
          { label: "Photos uploaded", value: totalPhotos, total: "Across all events" },
          { label: "Guest visits", value: totalVisits, total: "QR & direct opens" },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-[#e6e2da] bg-white p-5">
            <p className="text-xs font-medium text-[#5c5b55]">{stat.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{stat.value}</p>
            <p className="mt-1 text-xs text-[#5c5b55]">{stat.total}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c5b55]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events..."
            className="w-full rounded-xl border border-[#e6e2da] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#161614]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#e6e2da] bg-white px-3 py-2 text-sm outline-none focus:border-[#161614]"
        >
          <option value="all">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="unpublished">Unpublished</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#d7d2c8] bg-white px-6 py-16 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-[#8f8c83]" />
          <h2 className="mt-3 text-base font-semibold">No events yet</h2>
          <p className="mt-1 text-sm text-[#5c5b55]">
            {initialEvents.length === 0
              ? "Create your first event to generate a printable QR code and start uploading photos."
              : "No events match your current search or filter."}
          </p>
          {initialEvents.length === 0 && (
            <Link
              href="/events/new"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#161614] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2d2d2a]"
            >
              <Plus className="h-4 w-4" />
              Create your first event
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-col justify-between rounded-2xl border border-[#e6e2da] bg-white p-5 transition hover:border-[#c9c3b8]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/events/${ev.id}`}
                    className="text-lg font-semibold tracking-tight hover:underline"
                  >
                    {ev.title}
                  </Link>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                      statusColors[ev.status] ?? statusColors.draft
                    }`}
                  >
                    {ev.status}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5c5b55]">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {ev.event_date}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="h-3.5 w-3.5" />
                    {ev.photo_count} photos
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {ev.visit_count} visits
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded-md bg-[#f3f1ec] px-2 py-0.5 text-[#5c5b55]">
                    {ev.access_mode === "private_code" ? "Private code" : "Unlisted link"}
                  </span>
                  {ev.allow_browse && (
                    <span className="rounded-md bg-[#f3f1ec] px-2 py-0.5 text-[#5c5b55]">
                      Browse enabled
                    </span>
                  )}
                  {ev.allow_face_search && (
                    <span className="rounded-md bg-[#f3f1ec] px-2 py-0.5 text-[#5c5b55]">
                      Selfie search
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#f0ede6] pt-4">
                <Link
                  href={`/events/${ev.id}`}
                  className="rounded-lg bg-[#161614] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2d2d2a]"
                >
                  Manage event
                </Link>
                <Link
                  href={`/events/${ev.id}?tab=qr`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e6e2da] px-3 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#f3f1ec]"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  QR code
                </Link>
                <a
                  href={`${eventBaseUrl.replace(/\/$/, "")}/e/${ev.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#e6e2da] px-3 py-1.5 text-xs font-medium text-[#161614] hover:bg-[#f3f1ec]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Guest view
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
