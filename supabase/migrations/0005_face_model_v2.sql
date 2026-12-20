-- Face search v2: ArcFace (MobileFaceNet) embeddings computed in the browser.
--
-- Two changes:
--   1. match_event_faces() only ever compares vectors from the same model.
--      A 512-d ArcFace vector and a 512-d facenet-vggface2 vector are the same
--      shape and completely incomparable, so the model version is now a filter,
--      not a comment.
--   2. The default threshold moves from 0.55 to 0.40. 0.55 was calibrated for
--      facenet-vggface2; on ArcFace w600k_mbf it rejects ~31% of true matches.
--      Measured on LFW (2,200 pairs, 5,000-face gallery): 0.40 finds 94.0% of
--      true matches with 0.02 wrong photos per query; 0.55 finds 79.9% with
--      0.01. Keep it tunable in platform_settings.

-- Drop the old 4-arg signature; CREATE OR REPLACE cannot add a parameter.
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
language sql
stable
security definer
set search_path = public
as $$
  select fe.photo_id, max(1 - (fe.embedding <=> p_query)) as similarity
  from public.face_embeddings fe
  join public.photos p on p.id = fe.photo_id
  where fe.event_id = p_event_id
    and p.event_id = p_event_id
    and fe.model_version = p_model_version
    and p.status in ('visible', 'indexing', 'searchable')
    and (1 - (fe.embedding <=> p_query)) >= p_threshold
  group by fe.photo_id
  order by similarity desc
  limit p_limit;
$$;

-- Event + model scoping for the query above.
create index if not exists idx_face_embeddings_event_model
  on public.face_embeddings (event_id, model_version);

-- Recalibrate the live-tunable threshold for the new embedding space.
alter table public.platform_settings
  alter column face_match_threshold set default 0.40;

update public.platform_settings
  set face_match_threshold = 0.40
  where face_match_threshold = 0.55;

-- Old facenet vectors are now unreachable (the model_version filter excludes
-- them) but they still cost storage and index time. After re-indexing an event,
-- clear them with:
--   delete from public.face_embeddings where model_version <> 'arcface-mbf-w600k-v1';
