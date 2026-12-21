// Shapes returned by the metric RPCs in migration 0014. They exist because
// PostgREST returns at most 1,000 rows per request, so any count built by summing
// rows in JavaScript stops at 1,000 without saying so.

export type EventMetrics = {
  event_id: string;
  photo_count: number | string;
  storage_bytes: number | string;
  visits: number | string;
  qr_visits: number | string;
  selfie_searches: number | string;
  downloads: number | string;
  unique_guests: number | string;
};

export type OwnerMetrics = {
  owner_id: string;
  event_count: number | string;
  published_events: number | string;
  photo_count: number | string;
  storage_bytes: number | string;
  visits: number | string;
  selfie_searches: number | string;
  downloads: number | string;
  unique_guests: number | string;
};

/** Postgres bigint arrives as a string through PostgREST. */
export function num(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** Index RPC rows by their key so call sites keep their existing shape. */
export function byKey<T extends Record<string, unknown>>(
  rows: T[] | null | undefined,
  key: keyof T & string,
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const row of rows ?? []) {
    const id = row?.[key];
    if (typeof id === "string") out[id] = row;
  }
  return out;
}

/** Missing rows mean "no photos and no visits yet", not an error. */
export function metricValue(map: Record<string, unknown>, id: string, field: string): number {
  const row = map[id] as Record<string, unknown> | undefined;
  return num(row?.[field]);
}
