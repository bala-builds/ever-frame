# Everframe v0.1

Event photography delivery platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase**, and **Cloudflare R2**.

## Project structure

- `photostudio/` (`http://localhost:3000`) — Photographer dashboard + Guest event microsite (`/e/:slug`) + QR attribution route (`/q/:token`)
- `admin/` (`http://localhost:3001`) — Platform administrator operations console (`ADM-01`–`ADM-05`)
- `supabase/migrations/` — Postgres schema, `pgvector` support, RLS policies, and initial admin promotion (`balabot0204@gmail.com`)
- `.env` — Shared environment variables (never commit; see `.env.example`)

## Setup steps

### 1. Apply database migrations
Open **Supabase Dashboard → SQL Editor** and run in order:
1. `supabase/migrations/0001_initial_schema.sql`
2. *(Optional, if `balabot0204@gmail.com` already signed up before step 1)* `supabase/migrations/0002_promote_admin.sql`
3. `supabase/migrations/0003_face_threshold_setting.sql`
4. `supabase/migrations/0004_pgvector_hnsw_index.sql`
5. `supabase/migrations/0005_face_embeddings_partitioned.sql`
6. `supabase/migrations/0006_match_event_faces_hnsw.sql`
7. `supabase/migrations/0007_storage_used_counter.sql`
8. `supabase/migrations/0008_face_threshold_arcface.sql`
9. `supabase/migrations/0009_enforce_face_embeddings_rls.sql` *(safety check enforcing RLS on partitioned `face_embeddings`)*
10. `supabase/migrations/0010_face_search_privileges_and_storage_guard.sql`
11. `supabase/migrations/0011_repair_existing_install.sql` *(idempotent: also repairs a database that already ran the earlier files)*

### 2. Configure Cloudflare R2 CORS
In **Cloudflare Dashboard → R2 → `everframe` → Settings → CORS Policy**, allow `GET`, `PUT`, `HEAD` from `http://localhost:3000` and `http://localhost:3001`, and from the deployed studio and admin origins (browser uploads fail with a CORS error until those are added), with `AllowedHeaders: ["*"]` and `ExposeHeaders: ["ETag", "Content-Length", "Content-Type"]`.

### 3. Install dependencies & run both apps
```bash
# Terminal 1 — Photographer Studio & Guest Microsite (:3000)
cd photostudio && npm install && npm run dev

# Terminal 2 — Admin Console (:3001)
cd admin && npm install && npm run dev
```

### 4. First admin account
Sign up once via `http://localhost:3000/signup` with `balabot0204@gmail.com` (the DB trigger automatically assigns `role = 'admin'`). Then sign in at `http://localhost:3001/login`. Enable MFA in Supabase Auth before production launch.

### 5. Password reset
Both the "Forgot password?" link and the admin console's "send reset" email land on
`/reset-password` in the studio app, which calls `supabase.auth.updateUser`. The
redirect target is built from `PUBLIC_EVENT_BASE_URL`, so that variable has to be the
public origin before photographers can use reset links.

### 6. Deployment checklist
- `PUBLIC_EVENT_BASE_URL` and `ADMIN_BASE_URL` set to the deployed origins, not localhost.
- `TOKEN_ENCRYPTION_KEY` set to 32 base64 bytes (Drive tokens, IP hashes, OAuth state).
- `DRIVE_WEBHOOK_SECRET` set, and the same value given to whatever calls the reconcile route.
- R2 CORS rule includes both deployed origins.
- Migrations 0001 through 0011 applied in order.

## Phase 3 & 4 notes
- **Google Drive auto-sync (Phase 3):** Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` to `.env` when ready to wire OAuth + `changes.watch`.
- **Selfie face search (Phase 4):** runs **100% free in the browser** via `onnxruntime-web` (single-threaded SIMD). `photostudio/src/lib/face-embed-client.ts` loads SCRFD (`det_500m.onnx`, 2.41 MB raw / 2.23 MB gzip), ArcFace `w600k_mbf.onnx` (12.99 MB raw / 12.05 MB gzip), and `ort-wasm-simd-threaded.wasm` (14.16 MB raw / 3.63 MB gzip) — **~29.6 MB raw / ~17.9 MB gzipped over CDN**, cached immutably after first load. Raw selfies never leave the guest's phone; only a 512-d unit vector is sent to `/api/guest/[slug]/search` (`pgvector` HNSW partitioned index). Event photos auto-index in the photographer's browser right after upload or Drive **Sync now** (photos synced while the tab is closed index the next time the event tab is opened).
  - `face_embeddings.model_version` is a hard filter in `match_event_faces()`: run migrations `0005`–`0009` and re-index any old `facenet-vggface2` events (incompatible with ArcFace vectors).
  - Default match threshold is `0.40` (tunable live in Admin → Settings via `platform_settings.face_match_threshold`).
  - **Licensing:** Bundled InsightFace `buffalo_s` weights (`det_500m.onnx`, `w600k_mbf.onnx`) are for **non-commercial research use only**. Resolve commercial licensing or swap weights before charging paying clients.
