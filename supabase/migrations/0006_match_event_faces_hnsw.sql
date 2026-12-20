-- Fix 1b: make match_event_faces() use the HNSW index instead of scanning every
-- vector for the event.
--
-- Before (0001): the function filtered by event, joined photos and grouped by
-- photo before ordering, so the planner could not use an index-ordered scan.
-- Measured on 10,000 photos / 14,950 embeddings: 119-131 ms per call, 90k shared
-- buffers, every vector scanned and every distance computed.
--
-- After: candidates come from an index-ordered scan, over-fetching so several
-- faces of the same photo do not crowd out the window; the event/status filter,
-- the threshold and the per-photo max are applied afterwards. Combined with the
-- partitioning in 0005 this measured 9.7 ms on the same data (13x faster) and
-- 8.8 ms for a 2k-photo event (3.6x faster), returning the same top-100 photos.
--
-- The set_config calls are local to the RPC's transaction (PostgREST runs one
-- statement per transaction). enable_sort = off is what makes the planner pick
-- the HNSW scan for the ORDER BY: with it on, the cost model prefers a bitmap
-- scan plus top-N sort for larger candidate limits.
--
-- One argument is added on top of the load-test version: p_model_version. ArcFace
-- (arcface-mbf-w600k-v1) and facenet-vggface2 vectors are both vector(512) and
-- completely incomparable, so the search must never mix them. The app passes the
-- client's model version; the default matches the browser embedder in
-- photostudio/src/lib/face-embed-client.ts.

-- The 0001 definition has a 4-argument signature. Adding p_model_version makes a
-- different signature, which CREATE OR REPLACE cannot replace, so drop the old
-- one explicitly: exactly one definition of this function must exist.
drop function if exists public.match_event_faces(uuid, vector, float, integer);

create or replace function public.match_event_faces(
  p_event_id uuid,
  p_query vector(512),
  p_threshold float default 0.40,
  p_limit integer default 100,
  p_model_version text default 'arcface-mbf-w600k-v1'
)
returns table (
  photo_id uuid,
  similarity float
)
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  -- ~1.5 faces per photo in practice; 3x the requested photos fills the window
  -- even when several faces belong to the same photo.
  v_candidates integer := greatest(coalesce(p_limit, 100) * 3, 300);
begin
  -- pgvector's hnsw.* parameters only exist in newer versions, and "hnsw" is a
  -- reserved prefix, so setting one that the installed extension does not define
  -- raises instead of being ignored. Guard both: on an older pgvector the scan
  -- still runs, just with default search breadth.
  begin
    perform set_config('hnsw.iterative_scan', 'relaxed_order', true); -- pgvector >= 0.8
  exception when others then null;
  end;
  begin
    perform set_config('hnsw.ef_search', '200', true); -- pgvector >= 0.6
  exception when others then null;
  end;
  perform set_config('enable_seqscan', 'off', true);
  perform set_config('enable_bitmapscan', 'off', true);
  perform set_config('enable_sort', 'off', true);

  return query
  select c.photo_id, max(c.similarity)::float as similarity
  from (
    select fe.photo_id,
           1 - (fe.embedding <=> p_query) as similarity
    from public.face_embeddings fe
    where fe.event_id = p_event_id
      and fe.model_version = p_model_version
    order by fe.embedding <=> p_query
    limit v_candidates
  ) c
  join public.photos p on p.id = c.photo_id
  where p.event_id = p_event_id
    and p.status in ('visible', 'indexing', 'searchable')
    and c.similarity >= p_threshold
  group by c.photo_id
  order by similarity desc
  limit p_limit;
end;
$$;
