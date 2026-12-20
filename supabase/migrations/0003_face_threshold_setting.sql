-- Add live-tunable face_match_threshold to platform_settings (idempotent)

alter table public.platform_settings
  add column if not exists face_match_threshold real not null default 0.55
  check (face_match_threshold between 0.20 and 0.95);
