-- Fix 1a: partition face_embeddings by event so a face search only touches one
-- sixteenth of the table.
--
-- Why: match_event_faces() is always scoped to a single event, but the table is
-- global. With one HNSW index over every event's faces, a query for one event
-- either scans all vectors (the old function: 131 ms for a 10k-photo event,
-- 32 ms for a 2k-photo event once a second event existed) or has to walk the
-- index filtering by event (measured: 95 ms for the 2k-photo event, worse than
-- the scan). Partitioning by hash(event_id) keeps one event's rows in one
-- partition, so both the index-ordered path and the fallback scan work on
-- ~1/16 of the data.
--
-- Measured after this migration + 0006 on 17,959 embeddings across two events:
-- 10k-photo event 131 ms -> 9.7 ms, 2k-photo event 32 ms -> 8.8 ms.
--
-- Cost: one table rebuild (ACCESS EXCLUSIVE on face_embeddings for the duration).
-- 17,959 rows took 46 s on a free-tier instance, mostly HNSW index build. Run it
-- during a quiet window. Sizing: 16 partitions is comfortable to roughly
-- 500k embeddings; beyond that rebuild with more partitions (or move to
-- per-event partitions for the few very large events).

begin;

alter table public.face_embeddings rename to face_embeddings_old;

create table public.face_embeddings (
  id uuid not null default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  embedding vector(512) not null,
  model_version text not null,
  quality_score real,
  bbox jsonb,
  created_at timestamptz not null default now(),
  primary key (id, event_id)
) partition by hash (event_id);

do $$
begin
  for i in 0..15 loop
    execute format(
      'create table public.face_embeddings_p%s partition of public.face_embeddings for values with (modulus 16, remainder %s)',
      i, i
    );
  end loop;
end $$;

insert into public.face_embeddings (id, photo_id, event_id, embedding, model_version, quality_score, bbox, created_at)
select id, photo_id, event_id, embedding, model_version, quality_score, bbox, created_at
from public.face_embeddings_old;

drop table public.face_embeddings_old;

-- Same indexes as before, now created per partition.
create index if not exists idx_face_embeddings_event_id on public.face_embeddings (event_id);
create index if not exists idx_face_embeddings_photo_id on public.face_embeddings (photo_id);
create index if not exists idx_face_embeddings_event_photo on public.face_embeddings (event_id, photo_id);
create index if not exists idx_face_embeddings_hnsw_cosine
  on public.face_embeddings using hnsw (embedding vector_cosine_ops)
  with (m = 16, ef_construction = 64);

-- This is a new table, so it inherits none of the old table's security. Two
-- things are required, and both matter:
--   * RLS on, with no policies: every client role is denied, and all access goes
--     through the server routes using the service key (0001 says the same for the
--     original table);
--   * no grants to anon/authenticated. Supabase's default privileges hand new
--     public tables full DML to those roles, so a table with RLS off and those
--     grants would let anyone holding the public anon key read, rewrite or wipe
--     every event's face embeddings. Revoke explicitly rather than rely on the
--     defaults.
alter table public.face_embeddings enable row level security;
revoke all on public.face_embeddings from anon, authenticated;
grant all on public.face_embeddings to service_role;

analyze public.face_embeddings;

commit;
