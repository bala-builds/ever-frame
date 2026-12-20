# Everframe v0.1

Event photography delivery platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase**, and **Cloudflare R2**.

## Project structure

- `photostudio/` (`http://localhost:3000`) — Photographer dashboard + Guest event microsite (`/e/:slug`) + QR attribution route (`/q/:token`)
- `admin/` (`http://localhost:3001`) — Platform administrator operations console (`ADM-01`–`ADM-05`)
- `supabase/migrations/` — Postgres schema, `pgvector` support, RLS policies, and initial admin promotion (`balabot0204@gmail.com`)
- `.env` — Shared environment variables (never commit; see `.env.example`)

## Setup steps

### 1. Apply database migrations
Open **Supabase Dashboard → SQL Editor** and run:
1. `supabase/migrations/0001_initial_schema.sql`
2. *(Optional, if `balabot0204@gmail.com` already signed up before step 1)* `supabase/migrations/0002_promote_admin.sql`

### 2. Configure Cloudflare R2 CORS
In **Cloudflare Dashboard → R2 → `everframe` → Settings → CORS Policy**, allow `GET`, `PUT`, `HEAD` from `http://localhost:3000` and `http://localhost:3001` with `AllowedHeaders: ["*"]` and `ExposeHeaders: ["ETag", "Content-Length", "Content-Type"]`.

### 3. Install dependencies & run both apps
```bash
# Terminal 1 — Photographer Studio & Guest Microsite (:3000)
cd photostudio && npm install && npm run dev

# Terminal 2 — Admin Console (:3001)
cd admin && npm install && npm run dev
```

### 4. First admin account
Sign up once via `http://localhost:3000/signup` with `balabot0204@gmail.com` (the DB trigger automatically assigns `role = 'admin'`). Then sign in at `http://localhost:3001/login`. Enable MFA in Supabase Auth before production launch.

## Phase 3 & 4 notes
- **Google Drive auto-sync (Phase 3):** Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` to `.env` when ready to wire OAuth + `changes.watch`.
- **Selfie face search (Phase 4):** runs entirely in the browser. `photostudio/src/lib/face-embed-client.ts` loads SCRFD (`public/face/det_500m.onnx`, 2.5 MB) and ArcFace w600k_mbf (`public/face/w600k_mbf.onnx`, 13.6 MB) through onnxruntime-web, produces a 512-d embedding on the guest's phone, and posts only that vector to `/api/guest/[slug]/search`. The raw selfie never leaves the device. Event photos are embedded the same way from the studio tab via `/api/events/[id]/face-index` (GET work list, POST embeddings). No Python, no PyTorch, no Modal worker.
  - Apply migrations `0005_face_embeddings_partitioned.sql`, `0006_match_event_faces_hnsw.sql`, `0007_storage_used_counter.sql`, `0008_face_threshold_arcface.sql` and `0009_profile_storage_guard.sql` in that order, then re-index each event: `face_embeddings.model_version` is a hard filter in `match_event_faces()`, so facenet-vggface2 vectors are unreachable by design once the new model is in use. 0005 rebuilds the table under an ACCESS EXCLUSIVE lock (about 46 s at 18k rows); run it in a quiet window and `analyze public.face_embeddings;` after any bulk load.
  - Default match threshold is 0.40 for the new model (0.55 was calibrated for the old one). Tune it in `platform_settings.face_match_threshold`.
  - Model weights (InsightFace buffalo_s) are released for non-commercial research use. Resolve licensing before charging for events.
  - **Threading.** onnxruntime-web runs single-threaded here. Multi-threaded wasm needs COOP/COEP on the pages, which in turn needs every cross-origin subresource to send CORP; the gallery loads photos from R2 presigned URLs that do not, so isolation would break the gallery. All the timing numbers in the PR were measured single-threaded.
  - **Known gap: Drive photos are not indexed automatically.** With the worker gone, a photo imported by Drive sync stays `visible` until a photographer opens that event in the studio and runs face indexing, because the embedding happens in the browser. Uploads from the studio are indexed the same way. Smallest fix without a worker: a Vercel cron (every 5 minutes) hitting a route that runs onnxruntime-node on queued `face_index` jobs, 25 photos per invocation, reading the models from R2, with a 300 s function timeout on Pro. That is not in this PR.
  - **Hosting the models on R2 (optional).** `photostudio/public/face/` ships the models so local dev and a plain Vercel deploy work with no setup. For production, serve them from R2 so the ~31 MB per device does not count against Vercel bandwidth: upload `det_500m.onnx`, `w600k_mbf.onnx`, `ort-wasm-simd-threaded.wasm` and `ort-wasm-simd-threaded.mjs` to a `face/` prefix in the bucket, add a CORS rule allowing `GET`/`HEAD` from the app origins, then set `NEXT_PUBLIC_FACE_MODEL_BASE` to that prefix. Unset, the app falls back to `/face/`.
