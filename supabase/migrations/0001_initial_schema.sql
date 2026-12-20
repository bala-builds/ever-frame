-- Everframe v0.1 Initial Schema
-- Run in Supabase SQL Editor or via `supabase db push`

create extension if not exists pgcrypto;
create extension if not exists vector;

-- ============================================================================
-- Helper functions
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- Profiles (extends auth.users)
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'photographer' check (role in ('admin', 'photographer')),
  display_name text not null default '',
  studio_name text not null default '',
  contact_phone text not null default '',
  brand_color text not null default '#111827',
  status text not null default 'active' check (status in ('active', 'pending', 'suspended')),
  event_quota integer not null default 25 check (event_quota >= 0),
  storage_quota_bytes bigint not null default 10737418240 check (storage_quota_bytes >= 0), -- 10 GB
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and status = 'active'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  assigned_role text := 'photographer';
  initial_status text := 'active';
  require_approval boolean := false;
begin
  if lower(new.email) = 'balabot0204@gmail.com' then
    assigned_role := 'admin';
  else
    select coalesce(ps.require_photographer_approval, false)
      into require_approval
    from public.platform_settings ps
    where ps.id = 1;

    if require_approval then
      initial_status := 'pending';
    end if;
  end if;

  insert into public.profiles (id, email, role, display_name, studio_name, status)
  values (
    new.id,
    lower(new.email),
    assigned_role,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'studio_name', ''),
    initial_status
  )
  on conflict (id) do update
    set email = excluded.email,
        role = case
          when lower(excluded.email) = 'balabot0204@gmail.com' then 'admin'
          else public.profiles.role
        end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- Platform settings (singleton row id = 1)
-- ============================================================================

create table if not exists public.platform_settings (
  id integer primary key check (id = 1),
  platform_name text not null default 'Everframe',
  require_photographer_approval boolean not null default false,
  default_retention_days integer not null default 90 check (default_retention_days between 1 and 3650),
  default_event_quota integer not null default 25 check (default_event_quota >= 1),
  default_storage_quota_bytes bigint not null default 10737418240 check (default_storage_quota_bytes >= 104857600),
  max_upload_mb integer not null default 25 check (max_upload_mb between 1 and 100),
  allowed_mime_types text[] not null default array['image/jpeg', 'image/png', 'image/webp'],
  enable_face_search boolean not null default false,
  enable_drive_sync boolean not null default false,
  calibration_version text not null default 'v0.1-uncalibrated',
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id) values (1) on conflict (id) do nothing;

drop trigger if exists trg_platform_settings_updated_at on public.platform_settings;
create trigger trg_platform_settings_updated_at
  before update on public.platform_settings
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Events
-- ============================================================================

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null unique,
  qr_token text not null unique,
  title text not null,
  description text not null default '',
  event_date date not null default current_date,
  timezone text not null default 'UTC',
  studio_name text not null default '',
  cover_key text,
  status text not null default 'draft' check (status in ('draft', 'published', 'unpublished', 'archived')),
  access_mode text not null default 'private_code' check (access_mode in ('unlisted', 'private_code')),
  access_code_hash text,
  access_version integer not null default 1 check (access_version >= 1),
  allow_browse boolean not null default false,
  allow_face_search boolean not null default false,
  allow_downloads boolean not null default true,
  watermark_previews boolean not null default false,
  watermark_downloads boolean not null default false,
  media_source text not null default 'direct' check (media_source in ('direct', 'drive', 'both')),
  retention_days integer not null default 90 check (retention_days between 1 and 3650),
  expires_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_events_owner_id on public.events(owner_id);
create index if not exists idx_events_status on public.events(status);
create index if not exists idx_events_slug on public.events(slug);
create index if not exists idx_events_qr_token on public.events(qr_token);

drop trigger if exists trg_events_updated_at on public.events;
create trigger trg_events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Guest access sessions & rate limiting
-- ============================================================================

create table if not exists public.event_access_sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  session_token_hash text not null unique,
  access_version integer not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_event_access_sessions_event_id on public.event_access_sessions(event_id);

create table if not exists public.event_access_attempts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  ip_hash text not null,
  failed_count integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  unique (event_id, ip_hash)
);

-- ============================================================================
-- Google Drive connections (Phase 3 ready)
-- ============================================================================

create table if not exists public.drive_connections (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique references public.events(id) on delete cascade,
  folder_url text not null default '',
  folder_id text not null default '',
  encrypted_refresh_token text,
  include_nested_folders boolean not null default false,
  change_page_token text,
  watch_channel_id text,
  watch_resource_id text,
  watch_expires_at timestamptz,
  status text not null default 'disconnected' check (
    status in ('disconnected', 'pending_oauth', 'connected', 'syncing', 'error', 'expired', 'paused')
  ),
  file_count_discovered integer not null default 0,
  last_synced_at timestamptz,
  next_reconcile_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_drive_connections_status on public.drive_connections(status);

drop trigger if exists trg_drive_connections_updated_at on public.drive_connections;
create trigger trg_drive_connections_updated_at
  before update on public.drive_connections
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Photos
-- ============================================================================

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  source text not null default 'direct' check (source in ('direct', 'drive')),
  source_file_id text,
  source_version text,
  content_hash text,
  original_filename text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes bigint not null check (file_size_bytes > 0),
  width integer,
  height integer,
  original_key text not null,
  thumb_320_key text,
  thumb_640_key text,
  thumb_1280_key text,
  watermark_key text,
  status text not null default 'pending' check (
    status in ('pending', 'importing', 'visible', 'indexing', 'searchable', 'failed', 'removed')
  ),
  error_message text,
  face_count integer not null default 0,
  is_cover boolean not null default false,
  captured_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_photos_event_created on public.photos(event_id, created_at desc);
create index if not exists idx_photos_owner_id on public.photos(owner_id);
create index if not exists idx_photos_status on public.photos(status);

create unique index if not exists uq_photos_event_source_file
  on public.photos(event_id, source, source_file_id)
  where source_file_id is not null and status <> 'removed';

create unique index if not exists uq_photos_event_content_hash
  on public.photos(event_id, content_hash)
  where content_hash is not null and status <> 'removed';

drop trigger if exists trg_photos_updated_at on public.photos;
create trigger trg_photos_updated_at
  before update on public.photos
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Face embeddings (Phase 4 ready — strictly event-scoped, no identity keys)
-- ============================================================================

create table if not exists public.face_embeddings (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  embedding vector(512) not null,
  model_version text not null,
  quality_score real,
  bbox jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_face_embeddings_event_id on public.face_embeddings(event_id);
create index if not exists idx_face_embeddings_photo_id on public.face_embeddings(photo_id);

create or replace function public.match_event_faces(
  p_event_id uuid,
  p_query vector(512),
  p_threshold float default 0.45,
  p_limit integer default 100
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
  select
    fe.photo_id,
    max(1 - (fe.embedding <=> p_query))::float as similarity
  from public.face_embeddings fe
  join public.photos p on p.id = fe.photo_id
  where fe.event_id = p_event_id
    and p.event_id = p_event_id
    and p.status in ('visible', 'indexing', 'searchable')
    and (1 - (fe.embedding <=> p_query)) >= p_threshold
  group by fe.photo_id
  order by similarity desc
  limit p_limit;
$$;

-- ============================================================================
-- Ingest / background jobs
-- ============================================================================

create table if not exists public.ingest_jobs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  photo_id uuid references public.photos(id) on delete set null,
  job_type text not null check (
    job_type in ('direct_upload', 'thumbnail', 'drive_backfill', 'drive_delta', 'face_index', 'purge')
  ),
  source text not null default 'direct' check (source in ('direct', 'drive', 'system')),
  idempotency_key text not null unique,
  state text not null default 'queued' check (
    state in ('queued', 'running', 'completed', 'failed', 'dead_letter', 'paused')
  ),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  sanitized_error text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ingest_jobs_event_state on public.ingest_jobs(event_id, state);
create index if not exists idx_ingest_jobs_state_created on public.ingest_jobs(state, created_at desc);

drop trigger if exists trg_ingest_jobs_updated_at on public.ingest_jobs;
create trigger trg_ingest_jobs_updated_at
  before update on public.ingest_jobs
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Anonymous / session-level analytics
-- ============================================================================

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  session_id text not null,
  event_type text not null check (
    event_type in (
      'qr_visit',
      'page_view',
      'gallery_open',
      'photo_view',
      'download_request',
      'download_complete',
      'selfie_attempt',
      'selfie_complete',
      'selfie_zero_match'
    )
  ),
  photo_id uuid references public.photos(id) on delete set null,
  source_attribution text not null default 'unknown' check (
    source_attribution in ('qr', 'direct_link', 'unknown')
  ),
  dedupe_key text unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_analytics_events_event_time on public.analytics_events(event_id, created_at desc);
create index if not exists idx_analytics_events_type on public.analytics_events(event_type);

-- ============================================================================
-- Guest removal / wrong-match reports
-- ============================================================================

create table if not exists public.photo_removal_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  photo_id uuid not null references public.photos(id) on delete cascade,
  request_type text not null check (request_type in ('wrong_match', 'removal_request')),
  reason text not null default '',
  contact_email text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- ============================================================================
-- Immutable / append-only audit logs
-- ============================================================================

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text not null,
  actor_email text not null default '',
  action text not null,
  target_type text not null,
  target_id text not null default '',
  reason text not null default '',
  outcome text not null default 'success' check (outcome in ('success', 'denied', 'failed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_target on public.audit_logs(target_type, target_id);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.platform_settings enable row level security;
alter table public.events enable row level security;
alter table public.event_access_sessions enable row level security;
alter table public.event_access_attempts enable row level security;
alter table public.drive_connections enable row level security;
alter table public.photos enable row level security;
alter table public.face_embeddings enable row level security;
alter table public.ingest_jobs enable row level security;
alter table public.analytics_events enable row level security;
alter table public.photo_removal_requests enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update_own_safe_or_admin" on public.profiles;
create policy "profiles_update_own_safe_or_admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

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
       or new.storage_quota_bytes is distinct from old.storage_quota_bytes then
      raise exception 'Only administrators may modify role, status, or quotas';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_prevent_escalation on public.profiles;
create trigger trg_profiles_prevent_escalation
  before update on public.profiles
  for each row execute function public.prevent_profile_privilege_escalation();

-- Platform settings (admin only)
drop policy if exists "platform_settings_admin_all" on public.platform_settings;
create policy "platform_settings_admin_all" on public.platform_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- Events
drop policy if exists "events_owner_or_admin_select" on public.events;
create policy "events_owner_or_admin_select" on public.events
  for select using (owner_id = auth.uid() or public.is_admin());

drop policy if exists "events_owner_insert" on public.events;
create policy "events_owner_insert" on public.events
  for insert with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "events_owner_or_admin_update" on public.events;
create policy "events_owner_or_admin_update" on public.events
  for update using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "events_owner_or_admin_delete" on public.events;
create policy "events_owner_or_admin_delete" on public.events
  for delete using (owner_id = auth.uid() or public.is_admin());

-- Drive connections (no token exposure to clients; server API uses service role)
drop policy if exists "drive_connections_owner_or_admin_select" on public.drive_connections;
create policy "drive_connections_owner_or_admin_select" on public.drive_connections
  for select using (
    public.is_admin()
    or exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid())
  );

-- Photos
drop policy if exists "photos_owner_or_admin_select" on public.photos;
create policy "photos_owner_or_admin_select" on public.photos
  for select using (owner_id = auth.uid() or public.is_admin());

drop policy if exists "photos_owner_or_admin_insert" on public.photos;
create policy "photos_owner_or_admin_insert" on public.photos
  for insert with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "photos_owner_or_admin_update" on public.photos;
create policy "photos_owner_or_admin_update" on public.photos
  for update using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "photos_owner_or_admin_delete" on public.photos;
create policy "photos_owner_or_admin_delete" on public.photos
  for delete using (owner_id = auth.uid() or public.is_admin());

-- Ingest jobs
drop policy if exists "ingest_jobs_owner_or_admin_select" on public.ingest_jobs;
create policy "ingest_jobs_owner_or_admin_select" on public.ingest_jobs
  for select using (
    public.is_admin()
    or exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid())
  );

-- Analytics events
drop policy if exists "analytics_owner_or_admin_select" on public.analytics_events;
create policy "analytics_owner_or_admin_select" on public.analytics_events
  for select using (
    public.is_admin()
    or exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid())
  );

-- Removal requests
drop policy if exists "removal_requests_owner_or_admin" on public.photo_removal_requests;
create policy "removal_requests_owner_or_admin" on public.photo_removal_requests
  for all using (
    public.is_admin()
    or exists (select 1 from public.events e where e.id = event_id and e.owner_id = auth.uid())
  );

-- Audit logs (read-only for admins; writes happen via service role)
drop policy if exists "audit_logs_admin_select" on public.audit_logs;
create policy "audit_logs_admin_select" on public.audit_logs
  for select using (public.is_admin());

-- Note: face_embeddings, event_access_sessions, event_access_attempts have NO client policies.
-- All access to them goes through server-side API routes using SUPABASE_SECRET_KEY.
