-- Add HNSW cosine similarity index for fast 100+ concurrent guest face matching
-- Keeps match_event_faces() fast even with 10,000+ photos per event.

create index if not exists idx_face_embeddings_hnsw_cosine
  on public.face_embeddings
  using hnsw (embedding vector_cosine_ops)
  with (m = 16, ef_construction = 64);

-- Tune query-time search accuracy/speed balance
create index if not exists idx_face_embeddings_event_photo
  on public.face_embeddings (event_id, photo_id);
