import { createServiceSupabase } from "@/lib/supabase/server";
import { resolvePlatformFlags, type PlatformFlagRow, type PlatformFlags } from "@/lib/platform-flags";

/**
 * Reads the two feature gates from platform_settings (id = 1). On any read failure it
 * returns the "not configured" result, which leaves both features enabled.
 */
export async function getPlatformFlags(): Promise<PlatformFlags> {
  try {
    const service = createServiceSupabase();
    const { data } = await service
      .from("platform_settings")
      .select("enable_face_search, enable_drive_sync")
      .eq("id", 1)
      .maybeSingle();
    return resolvePlatformFlags(data as PlatformFlagRow | null);
  } catch {
    return resolvePlatformFlags(null);
  }
}
