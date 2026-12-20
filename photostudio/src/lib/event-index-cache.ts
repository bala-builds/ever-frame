import { createServiceSupabase } from "@/lib/supabase/server";

/**
 * Photo-index progress for a guest event page.
 *
 * The selfie search used to run two count(*) queries on every request (all
 * visible photos, and the searchable subset) just to phrase a sentence. Those
 * counts change only as indexing progresses, so they are cached per event for
 * 30s: a burst of guests costs two queries per event per 30s instead of four
 * per search.
 */
export type EventIndexCounts = { total: number; searchable: number };

const TTL_MS = 30_000;
const MAX_ENTRIES = 500;
const cache = new Map<string, { at: number; value: EventIndexCounts }>();

export async function getEventIndexCounts(eventId: string): Promise<EventIndexCounts> {
  const hit = cache.get(eventId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const service = createServiceSupabase();
  const [{ count: total }, { count: searchable }] = await Promise.all([
    service
      .from("photos")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .in("status", ["visible", "indexing", "searchable"]),
    service
      .from("photos")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("status", "searchable"),
  ]);

  const value: EventIndexCounts = { total: total ?? 0, searchable: searchable ?? 0 };
  if (cache.size > MAX_ENTRIES) cache.clear();
  cache.set(eventId, { at: Date.now(), value });
  return value;
}
