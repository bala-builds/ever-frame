-- Emergency safety patch (idempotent): ensures RLS is enabled on face_embeddings
-- even if 0005_face_embeddings_partitioned.sql was already executed before the fix.

alter table public.face_embeddings enable row level security;
revoke all on public.face_embeddings from public, anon, authenticated;
grant all on public.face_embeddings to service_role;
