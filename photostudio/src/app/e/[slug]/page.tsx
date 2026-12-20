import { notFound } from "next/navigation";
import { GuestEventClient } from "@/components/GuestEventClient";
import {
  getGuestEventBySlug,
  hasGuestSession,
  isEventAccessible,
} from "@/lib/guest-auth";
import { createPresignedGetUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function GuestEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getGuestEventBySlug(slug);

  if (!event) {
    notFound();
  }

  const available = isEventAccessible(event);
  if (!available.ok) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf9f7] px-6 text-center">
        <div className="max-w-sm rounded-3xl border border-[#e6e2da] bg-white p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#5c5b55]">
            {event.studio_name || "Everframe"}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{event.title}</h1>
          <p className="mt-3 text-sm text-[#5c5b55]">{available.reason}</p>
        </div>
      </div>
    );
  }

  const unlocked = await hasGuestSession(event);
  const coverUrl =
    isR2Configured() && event.cover_key
      ? await createPresignedGetUrl(event.cover_key, { expiresIn: 600 }).catch(() => null)
      : null;

  return (
    <GuestEventClient
      event={{
        id: event.id,
        slug: event.slug,
        title: event.title,
        description: event.description,
        event_date: event.event_date,
        studio_name: event.studio_name,
        access_mode: event.access_mode,
        allow_browse: event.allow_browse,
        allow_face_search: event.allow_face_search,
        allow_downloads: event.allow_downloads,
        watermark_previews: event.watermark_previews,
        cover_url: coverUrl,
      }}
      initiallyUnlocked={unlocked}
    />
  );
}
