-- Recalibrate the live-tunable match threshold for ArcFace embeddings.
--
-- 0.55 was chosen for facenet-vggface2, where cosine similarities between
-- different people sit around 0.4-0.6. On ArcFace w600k_mbf the distributions
-- separate much further apart: measured on LFW (2,200 pairs, 5,000-face
-- gallery) 0.55 finds only 68.6% of true matches, while 0.40 finds 94.0% with
-- 0.02 wrong photos per query. 0.35 finds 95.8% at 0.05 wrong.
--
-- Kept as its own migration so 0005-0007 (partitioning, function, storage
-- counter) stay exactly as the load test validated them.

alter table public.platform_settings
  alter column face_match_threshold set default 0.40;

update public.platform_settings
  set face_match_threshold = 0.40
  where face_match_threshold = 0.55;

-- The model_version filter in match_event_faces() needs this to stay an index
-- lookup per partition rather than a scan of the partition's rows.
create index if not exists idx_face_embeddings_event_model
  on public.face_embeddings (event_id, model_version);
