import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getGuestEventBySlug, hasGuestSession, isEventAccessible } from "@/lib/guest-auth";

const reportSchema = z.object({
  photo_id: z.string().uuid(),
  request_type: z.enum(["wrong_match", "removal_request"]),
  reason: z.string().trim().max(500).optional().default(""),
  contact_email: z.string().trim().email().optional().or(z.literal("")),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const event = await getGuestEventBySlug(slug);
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  if (!isEventAccessible(event).ok) return NextResponse.json({ error: "Event unavailable" }, { status: 403 });
  if (!(await hasGuestSession(event))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const service = createServiceSupabase();
  const { error } = await service.from("photo_removal_requests").insert({
    event_id: event.id,
    photo_id: parsed.data.photo_id,
    request_type: parsed.data.request_type,
    reason: parsed.data.reason,
    contact_email: parsed.data.contact_email ?? "",
  });

  if (error) return NextResponse.json({ error: "Could not submit report" }, { status: 500 });
  return NextResponse.json({ submitted: true });
}
