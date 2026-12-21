import { createServiceSupabase } from "@/lib/supabase/server";
import type { RateLimitRule } from "@/lib/guest-limits";

type ServiceClient = ReturnType<typeof createServiceSupabase>;

export { RATE_LIMITS, formatGuestCursor, parseGuestCursor, rateLimitKey } from "@/lib/guest-limits";

/**
 * Count one hit in Postgres. The old limiters were a module-level Map, which each
 * new serverless instance started empty, so the limit was per instance, not per guest.
 */
export async function hitRateLimit(
  service: ServiceClient,
  key: string,
  rule: RateLimitRule,
): Promise<{ allowed: boolean; used: number; retryAfterSeconds: number }> {
  const { data, error } = await service.rpc("guest_rate_limit_hit", {
    p_key: key,
    p_limit: rule.limit,
    p_window_seconds: rule.windowSeconds,
  });

  // Fail open on infrastructure errors: a broken limiter must not lock guests out
  // of a gallery they were invited to.
  if (error) return { allowed: true, used: 0, retryAfterSeconds: 0 };

  const row = ((data ?? []) as { allowed: boolean; used: number; retry_after_seconds: number }[])[0];
  if (!row) return { allowed: true, used: 0, retryAfterSeconds: 0 };

  return {
    allowed: Boolean(row.allowed),
    used: Number(row.used ?? 0),
    retryAfterSeconds: Number(row.retry_after_seconds ?? 0),
  };
}
