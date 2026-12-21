-- 0013: one Drive sync per event at a time.
--
-- syncEventDrive used to flip drive_connections.status to 'syncing' with no claim,
-- so the webhook (which ran a full sync inside the request) and a manual "Sync now"
-- could run at once, advance the same change_page_token and download everything
-- twice. The sync now claims the row with a conditional update and a stale timeout;
-- this column is the timestamp that makes the claim expirable when a serverless
-- function is killed mid-sync.

alter table public.drive_connections
  add column if not exists syncing_at timestamptz;

-- Release claims left behind by an interrupted function so the next reconcile can
-- take them over instead of the event being stuck on "syncing" forever.
update public.drive_connections
set status = 'connected',
    syncing_at = null,
    last_error = coalesce(last_error, 'The previous import was interrupted; it will resume on the next reconcile.')
where status = 'syncing'
  and (syncing_at is null or syncing_at < now() - interval '10 minutes');
