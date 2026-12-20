-- Promote initial platform admin (idempotent)
-- Run this after signing up with balabot0204@gmail.com if the user already existed
-- before 0001_initial_schema.sql was applied.

insert into public.profiles (id, email, role, display_name, status)
select
  u.id,
  lower(u.email),
  'admin',
  coalesce(u.raw_user_meta_data->>'full_name', 'Platform Admin'),
  'active'
from auth.users u
where lower(u.email) = 'balabot0204@gmail.com'
on conflict (id) do update
  set role = 'admin',
      status = 'active',
      updated_at = now();
