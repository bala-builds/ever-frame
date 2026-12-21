// Pure guest-access limits and cursor helpers: no imports, so they run under
// node:test without the app's module aliases.

export type RateLimitRule = { limit: number; windowSeconds: number };

/** Limits, in one place so the routes cannot drift apart. */
export const RATE_LIMITS = {
  /** Wrong access codes per event, across every IP. */
  accessCodeFailures: { limit: 50, windowSeconds: 15 * 60 },
  /** Selfie searches per event per IP. */
  selfieSearch: { limit: 5, windowSeconds: 10 * 60 },
  /** Downloads per event per IP. */
  download: { limit: 60, windowSeconds: 60 * 60 },
  /** Removal reports per event per IP. */
  report: { limit: 10, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

/** Stable key for one bucket. */
export function rateLimitKey(scope: string, id: string, discriminator: string): string {
  return `${scope}:${id}:${discriminator}`;
}

/** Guest gallery cursor: "created_at" alone skipped rows that share a timestamp. */
export function parseGuestCursor(raw: string | null): { createdAt: string; id: string | null } | null {
  if (!raw) return null;
  const [createdAt, id] = raw.split("|");
  if (!createdAt) return null;
  return { createdAt, id: id && id.length > 0 ? id : null };
}

export function formatGuestCursor(createdAt: string, id: string): string {
  return `${createdAt}|${id}`;
}
