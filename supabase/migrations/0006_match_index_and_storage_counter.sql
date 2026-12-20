-- Load-test fixes 1 and 3.
--
-- 1. match_event_faces() now uses the HNSW index. The previous body filtered by
--    event, joined photos and grouped by photo before ordering, which pushed the
--    planner onto a sequential scan of face_embeddings: 98.6 ms of DB CPU per
--    selfie search at 10,000 photos. The order-by-limit shape below measures
--    1.5 ms on the same data (load test, 10,000 photos), ~65x less.
-- 2. profiles.storage_used_bytes, maintained by a trigger, so the upload quota
--    check and the profile screen stop summing every photo the photographer owns.

-- ---------------------------------------------------------------------------
-- 1. Index-friendly face match
-- ---------------------------------------------------------------------------
-- Why not a per-event partial index: an event-scoped HNSW index would mean one
-- index per event (unbounded DDL, one index build per event, thousands of
-- indexes to maintain). The global HNSW index plus a btree on
-- (event_id, model_version) is the shape that scales. The trade-off is recall
-- under a selective filter: pgvector's HNSW scan walks the graph and discards
-- rows from other events, so a small event in a large table can return fewer
-- than p_limit rows on the first pass. Two mitigations, both here:
--   * the inner query over-fetches 5x p_limit (at least 50) before thresholding;
--   * hnsw.ef_search is raised to 200 for the duration of this function.
-- If an event ever returns visibly short result sets, raise the multiplier or
-- ef_search before reaching for anything more exotic.

drop function if exists public.match_event_faces(uuid, vector, float, integer, text);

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
language sql
stable
security definer
set search_path = public
set hnsw.ef_search = 200
as $$
  with candidates as (
    select fe.photo_id, fe.embedding <=> p_query as distance
    from public.face_embeddings fe
    where fe.event_id = p_event_id
      and fe.model_version = p_model_version
    order by fe.embedding <=> p_query
    limit greatest(p_limit * 5, 50)
  )
  select c.photo_id, max(1 - c.distance)::float as similarity
  from candidates c
  join public.photos p on p.id = c.photo_id
  where p.status in ('visible', 'indexing', 'searchable')
    and (1 - c.distance) >= p_threshold
  group by c.photo_id
  order by similarity desc
  limit p_limit;
$$;

-- ---------------------------------------------------------------------------
-- 2. Storage-used counter on profiles
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists storage_used_bytes bigint not null default 0
  check (storage_used_bytes >= 0);

-- Backfill from the photos table once, so the counter starts truthful.
update public.profiles p
set storage_used_bytes = coalesce(
  (
    select sum(ph.file_size_bytes)
    from public.photos ph
    where ph.owner_id = p.id
      and ph.status <> 'removed'
  ),
  0
);

create or replace function public.sync_profile_storage_used()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    if (new.status <> 'removed') then
      update public.profiles
        set storage_used_bytes = greatest(0, storage_used_bytes + new.file_size_bytes)
        where id = new.owner_id;
    end if;
    return new;
  elsif (tg_op = 'DELETE') then
    if (old.status <> 'removed') then
      update public.profiles
        set storage_used_bytes = greatest(0, storage_used_bytes - old.file_size_bytes)
        where id = old.owner_id;
    end if;
    return old;
  else
    if (old.owner_id = new.owner_id and old.status <> 'removed' and new.status <> 'removed') then
      if (old.file_size_bytes <> new.file_size_bytes) then
        update public.profiles
          set storage_used_bytes = greatest(0, storage_used_bytes - old.file_size_bytes + new.file_size_bytes)
          where id = new.owner_id;
      end if;
    else
      if (old.status <> 'removed') then
        update public.profiles
          set storage_used_bytes = greatest(0, storage_used_bytes - old.file_size_bytes)
          where id = old.owner_id;
      end if;
      if (new.status <> 'removed') then
        update public.profiles
          set storage_used_bytes = greatest(0, storage_used_bytes + new.file_size_bytes)
          where id = new.owner_id;
      end if;
    end if;
    return new;
  end if;
end;
$$;

drop trigger if exists trg_photos_storage_used on public.photos;
create trigger trg_photos_storage_used
  after insert or update or delete on public.photos
  for each row execute function public.sync_profile_storage_used();

-- Side effect worth knowing: every photo write now touches profiles, so
-- profiles.updated_at moves with uploads and removals. If that is unwanted,
-- relax the set_updated_at() trigger to skip storage-only updates.

-- Supabase/PostgREST caches the schema; pick up the new column without a restart.
notify pgrst, 'reload schema';
