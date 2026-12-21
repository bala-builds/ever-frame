# Scheduled work: Drive reconcile and face indexing

Nothing in the app runs on a timer of its own. Vercel Hobby cron fires once a day,
which is far too slow for the PRD's "a new Drive photo appears within a minute", so
the timers live outside the app.

## What runs now: GitHub Actions, every 5 minutes

`.github/workflows/everframe-reconcile.yml` calls
`POST /api/integrations/google-drive/reconcile` with the same bearer secret the
endpoint already requires. One call does three things:

1. Renews any push channel that is inside 24 hours of its six-day expiry, and stops
   the channel it replaces. Channel renewal used to live inside the sync, so an
   expired channel meant no sync, and no sync meant no renewal: auto-import died
   quietly after about a week.
2. Syncs up to ten connections whose `next_reconcile_at` has passed.
3. Marks a connection `error` when it has not synced successfully in 15 minutes, so
   the studio shows a problem instead of a healthy-looking connection that imports
   nothing.

### Setup (once, in the repository settings)

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `EVERFRAME_RECONCILE_URL` | `https://<studio-host>/api/integrations/google-drive/reconcile` |
| Secret | `DRIVE_WEBHOOK_SECRET` | the same value the app has in its environment |

Without both secrets the workflow fails loudly instead of pretending to run.

### Limits, stated plainly

- The minimum interval is 5 minutes, and GitHub delays scheduled runs under load,
  often by 5 to 15 minutes. Drive import is "within a few minutes", not instant.
  The push channel covers the instant case while it is alive.
- GitHub disables scheduled workflows in a public repository after 60 days with no
  repository activity. Any commit re-enables them.
- Actions minutes are free for public repositories, which this one is.

### Why not a Supabase scheduled function

`pg_cron` plus `pg_net` could call the same endpoint from inside the database, and
it would not depend on GitHub. It was not chosen because the endpoint needs the
app's secrets, which would then live in a table in the same database the app reads,
and because the face-index worker below cannot run in Postgres at all. One scheduler
that can host both jobs is simpler to reason about than two.

## Not built yet: face indexing without an open browser tab

Face embeddings are computed in the guest's browser today (`onnxruntime-web` against
`photostudio/public/face/*.onnx`), which is why indexing only advances while a
studio tab is open. A worker has to reproduce that pipeline in Node with
`onnxruntime-node` and `sharp`, read originals from R2, and write to
`face_embeddings`. The queued `face_index` jobs already exist, so the worker only
has to drain them.

Plan, in order:
1. Port the SCRFD detect plus ArcFace embed path from `face-embed-client.ts` to a
   Node script, and prove it reproduces the browser embeddings on the same photo
   (same model files, cosine similarity ~1.0).
2. Add it as a second job in the same workflow, every 5 minutes, with R2 and
   Supabase credentials as repository secrets.
3. Measure throughput and report it before promising a queue time.

Until then, a queued `face_index` job waits for a studio tab. That is honest and
visible; it is not silently lost.
