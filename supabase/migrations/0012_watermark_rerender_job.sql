-- 0012: watermarking has to be a property of the photo, not of the moment it was
-- uploaded.
--
-- Before this file, photos.watermark_key was written only inside uploads/complete,
-- and only when events.watermark_previews was already true. Turning watermarks on
-- afterwards left every existing photo without a derivative, and the guest routes
-- then fell back to the clean 640/1280 preview and to the original on download.
--
-- The app now queues a 'watermark' ingest job per photo when either flag flips on.
-- The job_type check has to allow it, and it has to allow it on databases that
-- already ran 0001 (where the constraint was created inline).

alter table public.ingest_jobs drop constraint if exists ingest_jobs_job_type_check;

alter table public.ingest_jobs
  add constraint ingest_jobs_job_type_check check (
    job_type in (
      'direct_upload',
      'thumbnail',
      'drive_backfill',
      'drive_delta',
      'face_index',
      'purge',
      'watermark'
    )
  );

-- Finding the next queued watermark job is the hot path of the drain loop.
create index if not exists idx_ingest_jobs_watermark_queue
  on public.ingest_jobs (event_id, created_at)
  where job_type = 'watermark' and state = 'queued';
