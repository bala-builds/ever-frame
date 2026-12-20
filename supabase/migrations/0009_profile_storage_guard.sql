-- The profile escalation guard from 0001 does not cover storage_used_bytes, which
-- 0007 adds. Without it a photographer can PATCH their own profile with
-- {"storage_used_bytes": 0} and get unlimited uploads: the quota check reads that
-- number, so zeroing it defeats the quota entirely.
--
-- The storage trigger itself writes this column while running inside the
-- uploader's request, so it raises everframe.storage_sync (0007) and the guard
-- accepts changes made under that flag. Everything else is still refused.

create or replace function public.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.event_quota is distinct from old.event_quota
       or new.storage_quota_bytes is distinct from old.storage_quota_bytes
       or (
         new.storage_used_bytes is distinct from old.storage_used_bytes
         and coalesce(current_setting('everframe.storage_sync', true), 'off') <> 'on'
       ) then
      raise exception 'Only administrators may modify role, status, quotas, or storage usage';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_prevent_escalation on public.profiles;
create trigger trg_profiles_prevent_escalation
  before update on public.profiles
  for each row execute function public.prevent_profile_privilege_escalation();

-- match_event_faces is SECURITY DEFINER (it has to be: it reads face_embeddings,
-- which no client role can read). Postgres grants EXECUTE on a new function to
-- PUBLIC by default, and 0006 recreated it, so an anon-key holder could call it
-- through PostgREST and use it as an oracle over other events' embeddings. The
-- app only ever calls it with the service key, so close the public grant.
revoke execute on function public.match_event_faces(uuid, vector, float, integer, text)
  from public, anon, authenticated;
grant execute on function public.match_event_faces(uuid, vector, float, integer, text)
  to service_role;
