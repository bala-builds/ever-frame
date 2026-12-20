import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { generateOpaqueToken } from "@/lib/security";
import { logAnalyticsEvent } from "@/lib/guest-auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const service = createServiceSupabase();

  const { data: event } = await service
    .from("events")
    .select("id, slug, status")
    .eq("qr_token", token)
    .maybeSingle();

  const origin = new URL(request.url).origin;

  if (!event) {
    return NextResponse.redirect(`${origin}/e/invalid`);
  }

  const cookieStore = await cookies();
  const sid = cookieStore.get("ef_sid")?.value || generateOpaqueToken(12);
  const bucket = Math.floor(Date.now() / (1000 * 60 * 5)); // 5-min dedupe window

  await logAnalyticsEvent({
    eventId: event.id,
    sessionId: sid,
    eventType: "qr_visit",
    source: "qr",
    dedupeKey: `qr:${event.id}:${sid}:${bucket}`,
  });

  const response = NextResponse.redirect(`${origin}/e/${event.slug}`);
  response.cookies.set("ef_sid", sid, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
  response.cookies.set("ef_src", "qr", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 2,
    path: "/",
  });
  return response;
}
