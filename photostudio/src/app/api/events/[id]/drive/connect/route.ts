import { NextResponse } from "next/server";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { isDriveOAuthConfigured } from "@/lib/env";
import { signOAuthState } from "@/lib/security";
import { buildDriveAuthUrl } from "@/lib/drive";
import { getPlatformFlags } from "@/lib/platform-settings";
import { DRIVE_SYNC_DISABLED_MESSAGE } from "@/lib/platform-flags";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  if (!isDriveOAuthConfigured()) {
    return NextResponse.json(
      { error: "Google Drive OAuth credentials are not configured in .env" },
      { status: 503 },
    );
  }

  // Platform-wide kill switch, same as face search. Read before the OAuth redirect so a
  // disabled platform never sends the photographer to Google and back for nothing.
  const flags = await getPlatformFlags();
  if (!flags.driveSyncEnabled) {
    return NextResponse.json({ error: DRIVE_SYNC_DISABLED_MESSAGE }, { status: 403 });
  }

  const { id } = await params;
  const service = createServiceSupabase();

  const [{ data: event }, { data: conn }] = await Promise.all([
    service
      .from("events")
      .select("id")
      .eq("id", id)
      .eq("owner_id", auth.profile.id)
      .maybeSingle(),
    service
      .from("drive_connections")
      .select("folder_id")
      .eq("event_id", id)
      .maybeSingle(),
  ]);

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }
  if (!conn?.folder_id) {
    return NextResponse.json(
      { error: "Save a valid Google Drive folder URL first." },
      { status: 400 },
    );
  }

  const state = signOAuthState({ eventId: event.id, userId: auth.profile.id });
  const authUrl = buildDriveAuthUrl(state);
  return NextResponse.json({ auth_url: authUrl });
}
