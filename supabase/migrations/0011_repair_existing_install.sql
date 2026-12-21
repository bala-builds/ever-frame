-- Repair migration: make an EXISTING install match the fixed files.
--
-- 0005, 0006 and 0007 were edited in place in the follow-up PR, which does nothing
-- on a database that already ran the merged versions: a migration never replays.
-- Everything those edits changed is therefore restated here, unconditionally and
-- idempotently, so the same file works on three kinds of database:
--   * one that never ran 0005 at all            -> the ALTER/REVOKE below are no-ops
--   * one that ran the vulnerable 0005          -> RLS goes back on, grants go away
--   * one that ran the old 0006/0007 functions  -> both are replaced with the fixed bodies
-- Run it after 0010; 0010 adds the function revoke and the profile guard, and the
-- storage trigger replaced here is what keeps that guard from blocking uploads.

-- ---------------------------------------------------------------------------
-- 1. face_embeddings: RLS on, no client grants (repairs a vulnerable 0005)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'face_embeddings' and c.relkind in ('r', 'p')
  ) then
    execute 'alter table public.face_embeddings enable row level security';
    execute 'revoke all on public.face_embeddings from public, anon, authenticated';
    execute 'grant all on public.face_embeddings to service_role';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. match_event_faces: guarded pgvector settings (repairs an old 0006)
-- ---------------------------------------------------------------------------
-- Identical to the fixed 0006. On pgvector below 0.8 the unguarded
-- hnsw.iterative_scan raised and every search failed.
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
  -- hnsw.* parameters exist only in newer pgvector, and "hnsw" is a reserved
  -- prefix, so setting one the installed extension does not define raises
  -- instead of being ignored — on pgvector < 0.8 that made every search fail.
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

-- ---------------------------------------------------------------------------
-- 3. storage trigger: raise the flag the profile guard accepts (repairs an old 0007)
-- ---------------------------------------------------------------------------
-- Without this the 0010 guard rejects the trigger's own update to
-- profiles.storage_used_bytes and every upload fails with
-- "Only administrators may modify role, status, quotas, or storage usage".
create or replace function public.sync_profile_storage_used()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_bytes bigint := 0;
  v_new_bytes bigint := 0;
begin
  -- The profile escalation guard (0010) refuses client updates to
  -- storage_used_bytes. This trigger runs inside the uploader's own request, so
  -- it raises a transaction-local flag that the guard accepts.
  perform set_config('everframe.storage_sync', 'on', true);
  if tg_op in ('UPDATE', 'DELETE') and old.status <> 'removed' then
    v_old_bytes := coalesce(old.file_size_bytes, 0);
  end if;

  if tg_op in ('INSERT', 'UPDATE') and new.status <> 'removed' then
    v_new_bytes := coalesce(new.file_size_bytes, 0);
  end if;

  if tg_op = 'UPDATE' and new.owner_id <> old.owner_id then
    update public.profiles
      set storage_used_bytes = greatest(0, storage_used_bytes - v_old_bytes)
      where id = old.owner_id;
    update public.profiles
      set storage_used_bytes = storage_used_bytes + v_new_bytes
      where id = new.owner_id;
    return new;
  end if;

  if v_new_bytes = v_old_bytes then
    return coalesce(new, old);
  end if;

  update public.profiles
    set storage_used_bytes = greatest(0, storage_used_bytes + (v_new_bytes - v_old_bytes))
    where id = coalesce(new.owner_id, old.owner_id);

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_photos_storage_used on public.photos;
create trigger trg_photos_storage_used
  after insert or delete or update of file_size_bytes, status, owner_id
  on public.photos
  for each row execute function public.sync_profile_storage_used();
