-- Fix 3 (0007): keep the per-photographer storage total on profiles instead of
-- recomputing it from every photo row on each upload.
--
-- Before: POST /api/events/[id]/uploads/init selected file_size_bytes for every
-- photo the photographer owns and summed them in Node. At 10,000 photos that is
-- a 10k-row round trip on every single upload (measured: init p50 478 ms,
-- p95 527 ms, most of it that scan).
--
-- After: profiles.storage_used_bytes is maintained by a trigger on photos, so
-- the upload path reads one number it already has (the profile row loaded by
-- the auth check). Backfill runs once, before the trigger is created.

alter table public.profiles
  add column if not exists storage_used_bytes bigint not null default 0
  check (storage_used_bytes >= 0);

-- Backfill from current photo rows (idempotent: recomputes, does not add).
update public.profiles p
set storage_used_bytes = coalesce((
  select sum(ph.file_size_bytes)
  from public.photos ph
  where ph.owner_id = p.id
    and ph.status <> 'removed'
), 0);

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

-- Prevent photographers from resetting their own storage_used_bytes via REST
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
       or new.storage_used_bytes is distinct from old.storage_used_bytes then
      raise exception 'Only administrators may modify role, status, or quotas';
    end if;
  end if;
  return new;
end;
$$;
