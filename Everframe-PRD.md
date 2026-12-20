# Everframe — Product Requirements Document

Document Version: 1.1 | Product Target: v0.1 (Proposed MVP) | Date: 19 December 2026

> **Document status:** This file is the canonical product and engineering specification, reconciled with `Everframe-v0.1-PRD-and-Roadmap.pdf` (executive summary and roadmap deck). *Everframe* is a working name. Architecture choices, latency numbers, TTLs, and schedules marked **proposed** are planning targets pending validation—not production commitments or measured benchmarks.

## 1. Product vision

**Product promise:** A photographer uploads photographs once. Guests scan an event QR code, browse the authorized gallery, or take a selfie to discover likely photos of themselves. No guest app installation is required.

Make professional event photography easy to deliver and discover. A photographer creates an event, receives an event-specific QR code, and uploads images directly or connects a Google Drive folder. Guests scan the QR code and open a mobile-first website with two choices: "View all photos" (if enabled by the event owner) or "Find my photos." Guests who choose the latter explicitly consent to a temporary selfie search, capture a selfie, and receive likely matching photos from that event.

The application has exactly two authenticated dashboard experiences sharing one backend: platform administrator and photographer. Guests use a separate, mobile-first event microsite without requiring a platform account. Access codes or guest verification may be enabled for private events.

**v0.1 definition of success:** A real pilot event can be created and published, images arrive automatically from a linked Drive folder (or direct upload fallback), and authorized guests can find and download likely matching images on both iOS and Android.

## 2. Goals and non-goals

**MVP goals**

- Enable photographers to self-register, log in, create and manage events, generate QR codes, upload media and monitor analytics.
- Give administrators global visibility and operational control over accounts, events, media, integrations, processing jobs, settings and analytics, subject to privacy controls.
- Support direct uploads and automatic import from an authorized Google Drive event folder.
- Display optimized photos as soon as ready, independently of face indexing.
- Deliver a simple, mobile-first guest search and download experience.
- Keep events isolated and prevent unauthorized access or cross-event face matching.

**Not in v0.1 MVP:** payments/subscriptions, native mobile apps, custom/in-app DSLR tethering software, direct camera FTP/FTPS receiver, video recognition, RAW/video editing, permanent guest face profiles, cross-event identity tracking, multi-photographer teams, or training models on customer photos. (External laptop tethering synced via Google Drive for desktop is supported indirectly via the Drive connector; see Section 7.) Billing can be added after usage and cost validation.

## 3. Roles and permission matrix

| Capability | Platform admin | Photographer | Guest |
|---|---|---|---|
| View global metrics and operational status | Yes | No | No |
| Manage photographer accounts | Yes | Own profile only | No |
| Create/edit/publish/archive events | Global | Own events | No |
| Generate/download QR codes | Global | Own events | Scan only |
| Configure access, downloads and retention | Global policy and overrides | Own events within policy | No |
| Upload/delete images; moderate media | Global, audited | Own events | No |
| Connect/reconnect Drive folder | Monitor or disable; no token exposure | Own event via authorization | No |
| Inspect or retry processing jobs | Global | Own event status and retry | No |
| View analytics | Global | Own account/events | No |
| Browse photos and search selfie | Authorized operational access only | Own events | Authorized event only |

Require MFA for all platform administrator logins. Admin access to original photographs must be purpose-limited, logged, and require step-up re-authentication where applicable. No role can retrieve guests' raw selfies after search, view reusable guest biometric templates, or access plaintext OAuth credentials.

## 4. Admin dashboard requirements

### ADM-01 — Overview
- Show total and active photographers, total/live/archived events, images imported/processed, storage use, guest sessions, QR-attributed visits, searches, downloads, ingest errors and worker health.
- Date filters, event/photographer drill-down and aggregate trend charts. Clearly distinguish sessions, invocations and unique estimated guests; do not count refreshes as unique guests.

### ADM-02 — Photographer management
- Search, filter, view details and activity, approve accounts if approval mode enabled, suspend/reactivate accounts, initiate secure password resets and enforce quotas.
- Suspension disables new dashboard writes and credentials; admin chooses whether existing event pages remain accessible, with a clear confirmation.
- Never reveal passwords, access tokens or guest selfies.

### ADM-03 — Event and media management
- Search all events; inspect status, owner, access configuration, image counts and synchronization progress.
- Publish/unpublish, archive, restore within retention, moderate individual photos, and initiate permanently destructive deletion with confirmation and a documented retention policy.
- Revocation must invalidate public access, cached delivery permissions and existing signed links as promptly as technically feasible.

### ADM-04 — Operations
- Monitor direct uploads, Drive sync connections, webhook/channel expiry, last sync, queue depth, failed imports, face-indexing failures, storage consumption and latency.
- Retry jobs idempotently, pause imports, disable a compromised connection, set concurrency and event/storage limits, obtain sanitized logs, and export aggregate analytics CSV (also linked from Settings).
- Alert on prolonged sync failure, quota exhaustion, unauthorized access or elevated error rates.

### ADM-05 — Platform settings and audit
- Event retention defaults, signup/approval rules, allowed media types, photo and storage limits, safe feature flags, search confidence calibration version, aggregate CSV export access, and platform branding.
- Immutable/tamper-evident audit trail for actor, action, timestamp, target, reason and outcome; enforce MFA on admin sessions and step-up authentication for high-impact operations (e.g., permanent deletion, suspension, original-photo access).

## 5. Photographer dashboard requirements

### PH-01 — Account and onboarding
- Sign up using email/password or optional Google sign-in; verify email, log in/out, recover account via expiring reset link, manage name/studio/contact and optional branding.
- Google sign-in is distinct from permission to read Drive files. A photographer must explicitly connect the event folder.
- Provide friendly empty states and onboarding steps. Enforce account/session isolation server-side.

### PH-02 — Dashboard home
- List owned events with cover, name, date, status, photo count, recent visits, sync state and quick actions.
- Create, edit, duplicate configuration (not images), publish, unpublish, archive, and search/filter events.

### PH-03 — Event creation wizard
1. Event name, optional description, date/timezone, cover and studio information.
2. Access mode: unlisted QR link or private access code/verified guest access. Unlisted links can be forwarded and are not true private authentication. For private events, rate-limit and temporarily lock out repeated failed access-code attempts.
3. Enable/disable "View all photos", consent-based face search, guest downloads, and optional watermark previews. Default to private access and browse disabled for sensitive events; no automatic public gallery. If watermarking is enabled, generate watermarked derivatives server-side and specify separately whether watermarks also apply to downloads.
4. Media source: direct upload, Google Drive folder, or both.
5. Set retention/expiry and publish after validation. Generate unique opaque event URL and stable QR code.

### PH-04 — Share and QR
- Display QR preview, event link, copy link, download high-resolution PNG and printable PDF with event name and readable short URL.
- Update details without changing QR; rotate/revoke link and regenerate QR if compromised. Track visits from a dedicated QR route separately from other traffic.
- Printed QR must remain usable at reasonable print size; test with common iOS/Android cameras.

### PH-05 — Direct uploads and gallery
- Drag-and-drop or select multiple JPEG/PNG/WebP images; validate file type by decoded signature, file limits, orientation and dimensions. RAW/video/HEIC are deferred unless supported explicitly.
- Use resumable/multipart uploads, progress, cancellation, retry, background processing and an error summary.
- Show image states: pending, importing, visible, indexing, searchable, failed or removed. A visible image need not be searchable yet.
- Filter by date/status/source, select cover, remove images, retry failures, and prevent duplicate ingestion using source ID/version and content hashes within the event.

### PH-06 — Google Drive connection
- Paste a folder URL, validate its format and folder ID, then authorize the event's folder using Google OAuth/Picker or an approved read-only sharing workflow. A link alone does not grant application access. Never require "anyone with the link" sharing.
- Verify access and scope to selected folder(s); use least-privilege scopes supported by the chosen workflow. Determine required Google OAuth verification/security assessment before rollout.
- Show file count, sample images, initial backfill progress, last successful sync, connection state, errors, next reconciliation and manual Sync now.
- Auto-import new and updated supported image files, including optionally configured nested folders; exclude unsupported files and private siblings. Deduplicate repeated events/imports.
- If a source image is removed or access is revoked, hide imported media promptly after detection and reconcile retained copies according to the disclosed retention settings. Disconnect stops future imports; photographer can explicitly choose to remove imported photos or retain authorized copies.
- If token expires, permission changes, or quota is exceeded, show actionable reconnect or retry status and preserve the event's valid media according to its policy.

### PH-07 — Analytics
- Per-event QR-attributed visits, total sessions, gallery opens, selfie-search attempts, completed searches, zero-match rate, photo views, download requests/completions, top downloaded photos, new images over time and sync health.
- Account-wide date ranges and CSV aggregate export. Anonymous/session-level analytics only; avoid sharing face-level identity records or guest selfies.
- Attribute repeat visits consistently using a privacy-first random session token (e.g., first-party cookie or `sessionStorage`), deduplicate retries, and label unique guests as *estimates* (private browsing, cookie clearing, and cross-device visits affect deduplication). Indicate that QR scans are inferred from the destination route rather than counting scans that never load the page.

## 6. Guest event microsite

### GU-01 — Landing
- Scan event QR or open link on iOS/Android/desktop. Show event cover/name/date, photographer branding, access prompt if required, and two navigation choices: View all photos and Find my photos (respect event settings).
- Expired/disabled events show an appropriate message, not cached private content. No app install or mandatory platform signup.

### GU-02 — View all photos
- Responsive image grid with lightweight thumbnails, cursor pagination, lazy loading and progressive enhancement.
- Open full-screen image preview; next/previous, download selected or individual images if allowed. Use original-resolution downloads only when permitted; protect URLs with short-lived signed links and apply watermark rules. For multi-photo downloads, enforce a documented per-request limit (or sequential download fallback) to bound server memory and egress.
- Show new media via server-sent events (SSE) or a short polling fallback without interrupting scrolling.

### GU-03 — Find my photos
- Explain purpose, event-only matching, limitations, consent, retention and removal/contact options before requesting camera permission. Guests may decline and use authorized browsing if enabled.
- Open front camera using HTTPS browser media APIs; allow retake and provide an optional selfie file fallback with the same consent and protections. Require one clearly visible face; do not search multiple faces, third-party photos, or intentionally spoofed inputs.
- Run consent-based event-scoped similarity search over indexed media. Present only sufficiently confident likely matches, including group photos. Do not display identity names or identify other people.
- Explain results may be incomplete or incorrect; show low/no-match and still-indexing states; support retry or refresh when new photos arrive. Allow report wrong match, request photo removal and contact photographer.
- For access-restricted events, use guest authorization independently of face similarity. A selfie match is not proof of identity; do not use it as the sole access control. Decide whether stronger verification/liveness is necessary for sensitive events before deployment. Do not promise perfect anti-spoofing.
- Do not store raw selfie or query embedding beyond the short-lived search job/session (proposed default: purge raw selfie immediately upon inference completion and hard-expire any in-memory/temporary query buffer or search result cache within 15 minutes); exclude them from logs, backups, analytics and model training. Do not create cross-event identity profiles.
- Use a clearly visible alternate guest path and accessible camera instructions. For minors or sensitive events, deploy only with appropriate organizer/participant permissions and safeguards; disable facial search when those cannot be established.

## 7. Camera delivery, Google Drive synchronization and fast delivery

### Supported capture-to-Everframe workflows (v0.1)

| Path | v0.1 status | Notes |
|---|---|---|
| Camera → laptop → Drive → Everframe | Supported | Uses external compatible tethering software + Google Drive for desktop. No custom camera software required. |
| Camera → `image.canon` → Drive → Everframe | Optional | Compatible Canon models and cloud-forwarding setup only. Verify exact camera model before committing support. |
| Manual upload → Everframe | Supported | Built-in fallback via direct dashboard upload; works without a Google Drive account. |
| Camera → secure FTP/FTPS → Everframe | Deferred (v0.2+) | Requires supported camera, hardened receiver, temporary event credentials, and retry handling. |

### Architecture
Google Drive folder → authorized Drive change feed → webhook receiver → durable import queue → image validation/decode → optimized thumbnail/object storage → gallery metadata/SSE notification → guest browser.

**Key speed decision:** Google Drive is an ingestion source, not the image CDN. Guests load optimized thumbnails from private object storage/CDN while downloading originals only on request. Background face indexing must not delay gallery display.

The parallel face pipeline detects faces and quality, generates embeddings for authorized event photos, stores them in an event-scoped vector index, and marks images searchable when complete.

### Drive integration
- Initial folder listing, paginated import and checkpointing; capture change-feed cursor before the initial scan and reconcile changes arriving during backfill.
- Register Drive API `changes.watch` notifications for the authorized account/drive, verify channel/resource identifiers and secret token, then enqueue a delta sync. Notifications signal that changes exist; call `changes.list` to retrieve their details and filter by allowed folder membership.
- Persist page tokens only after durable processing, handle expired channels and renew before expiry, and reconcile periodically even when notifications are missed. Use exponential backoff with jitter for quota/network errors and deduplicate retries.
- Start with reconciliation approximately every 1–5 minutes, configurable by quotas and event activity. Active event polling can be more frequent if budget and API quotas allow.
- Download via authenticated API, not scraped public Drive links. Protect OAuth refresh credentials with encryption and key management.
- **OAuth scope trade-off (verify before Phase 3):** `drive.file` works with Google Picker for user-selected items, whereas monitoring arbitrary *newly added* files inside a folder via `changes.watch` may require broader read scopes (e.g., `drive.readonly`) that trigger Google OAuth verification and potentially a security assessment. Prototype and confirm the exact scope requirement early so verification lead time does not block launch.
- Google Drive acts as source of truth for the folder, not the image CDN. Copy permitted originals or retain source references according to the photographer's selected storage policy; use generated CDN thumbnails for fast display. Direct uploads follow the same media processing pipeline.

### Why the website can be fast
- Generate modern compressed thumbnail variants (e.g. 320/640/1280 px), preserve image orientation, strip unnecessary EXIF/GPS from served derivatives, use responsive srcsets, CDN edge caching, authenticated signed delivery for private content, cursor pagination and lazy loading.
- Make photo visible immediately after validation/thumbnail generation. Face indexing happens asynchronously; do not block the whole gallery.
- Use parallel workers, bounded concurrency, queue backpressure, event fairness, retries and dead-letter jobs.
- Separate original downloads from gallery loading. Original files can be large; no guarantee of instantaneous original download.
- Avoid routing large image uploads through a request-bound frontend server. Authorize short-lived object-storage upload/download URLs server-side.

### Proposed performance objectives (not guaranteed)
Under normal test conditions: 10,000 existing indexed photos, 100 concurrent guest sessions, 10 Mbps mobile network, already warmed CDN where stated, 1–5 MB JPEG typical file, and adequately provisioned workers. Record p50/p95 and failures separately.
- Event first meaningful content: p95 ≤ 2 s (warm CDN); track cold loads separately.
- Cached thumbnail response: p95 ≤ 500 ms.
- Selfie match: p95 ≤ 3 s from receipt of valid selfie against indexed event; camera permission/capture/network upload excluded.
- Direct upload: first preview generally within seconds after successful transfer; indexing asynchronous.
- Drive new photo: aim for 5–30 s from completed upload in favorable conditions, but external notifications, quotas, connectivity, bursts and processing can make it longer. Do not advertise a hard SLA until measured. Show last sync and pending state.
- Load-test 10,000 photos/event and 100 concurrent guests; run a 100-image simultaneous import and verify no duplicate entries or missing files. Define higher tiers after capacity/cost tests.

Official implementation references (verify exact camera models, quotas, and authorization requirements during build):
- Drive push notifications: https://developers.google.com/workspace/drive/api/guides/push
- Drive change feed: https://developers.google.com/workspace/drive/api/guides/manage-changes
- Drive `changes.watch` API reference: https://developers.google.com/workspace/drive/api/reference/rest/v3/changes/watch
- Google Drive for desktop sync: https://support.google.com/drive/answer/10838124
- `image.canon` cloud forwarding: https://image.canon/st/en/connect-service.html
- Sony automatic FTP transfer example: https://helpguide.sony.net/di/ftp_2420/v1/en/contents/auto_transfer.html

## 8. Recommended implementation architecture

| Layer | Proposed technology | Decision status |
|---|---|---|
| Web UI | Next.js/React, TypeScript, responsive accessible components | Proposed default |
| API | FastAPI (Python) **or** TypeScript backend; authenticated REST endpoints | **TBD before Phase 1** (FastAPI simplifies face-ML worker sharing; TS reduces stack sprawl) |
| Auth | Managed auth **or** audited session implementation; email verification, MFA for admin | **TBD before Phase 1** |
| Database | PostgreSQL with tenant/event isolation, `pgvector` for event-scoped similarity | Proposed default |
| Image storage | S3-compatible private object storage with signed URLs/CDN | Proposed default |
| Ingestion | Durable queue + separate workers; Redis/BullMQ or managed equivalent | **TBD before Phase 1** |
| Face AI | Licensed face detector + embedding model; CPU/GPU workers as needed | **TBD before Phase 4** (shortlist model, license, compute budget, and thresholds) |
| Live updates | SSE with polling fallback | Proposed default |
| Drive | Google Drive API, OAuth/Picker, HTTPS webhook and scheduled reconciliation | Scope **TBD before Phase 3** |
| Observability | Metrics, structured redacted logs, error monitoring, alerts | Proposed default |
| Hosting | Managed frontend, API, background workers, DB and object storage | Budget **TBD before Phase 1** |

Confirm model-weight and software commercial-use licensing before selecting the production face model. Keep face inference provider replaceable behind an internal interface. Before Phase 4 exit, define:
- **Minimum input quality rules** (minimum face pixel size, blur/pose rejection, single-face enforcement for query selfies).
- **Threshold calibration protocol** on a consented test set covering varied lighting, angles, skin tones, group shots, and occlusion; record precision, recall, false-match rate (FMR), and false-non-match rate (FNMR) per threshold candidate. Do not claim universal accuracy.
- **Compute & cold-start sizing** (CPU vs. GPU worker cost and p95 latency under burst indexing and concurrent queries).

## 9. Core data model

- users: id, role, verified email, display name, status, timestamps.
- events: id, owner_id, opaque public slug, title, date, cover, status, access and download settings, retention.
- event_access_sessions: event_id, authorization state, expiry; hashed access code where applicable.
- drive_connections: event_id, folder_id, encrypted credential reference, cursor, channel/resource IDs, expiry, connection state, last sync.
- photos: id, event_id, source, source_file_id/version, checksum, object keys, dimensions, upload/index state, timestamps.
- face_embeddings: id, photo_id, event_id, vector, model version, quality metadata; no name or cross-event identity key. Treat embeddings as sensitive data; delete with media.
- ingest_jobs: event_id, source, idempotency key, state, attempts, sanitized error, timestamps.
- analytics_events: event_id, anonymized session, event type, source attribution, time; no face vectors.
- audit_logs: actor, target, action, outcome, reason, timestamp.

## 10. API outline

- POST /auth/signup, /auth/login, /auth/logout, /auth/reset
- GET/POST /photographer/events; GET/PATCH/DELETE /photographer/events/:id
- POST /photographer/events/:id/publish; GET /photographer/events/:id/qr
- POST /photographer/events/:id/uploads/init and /uploads/complete
- POST /photographer/events/:id/drive/connect, /drive/sync, /drive/disconnect; GET /drive/status
- POST /integrations/google-drive/webhook
- GET /e/:slug; POST /e/:slug/access; GET /e/:slug/photos?cursor=...
- POST /e/:slug/search (consented temporary selfie); GET /e/:slug/search/:jobId (short-lived authorized results)
- GET /e/:slug/live; POST /e/:slug/photos/:id/download
- GET /photographer/events/:id/analytics
- GET /admin/overview, /admin/users, /admin/events, /admin/jobs, /admin/analytics, /admin/audit
- PATCH /admin/users/:id, /admin/events/:id; POST /admin/jobs/:id/retry

Enforce permissions on every request. Route naming may change during implementation; these are design contracts, not deployed endpoints.

## 11. Security, privacy and accessibility

- TLS, secure HttpOnly cookies/CSRF defenses or equivalent, secure session lifecycle, MFA for administrators, rate limits and abuse monitoring.
- Validate MIME/size/decoded dimensions, reject unsafe files, sanitize metadata, never expose credentials or unrestricted storage URLs.
- Restrict all SQL queries/vector searches and storage access to authorized tenant/event. Test object-ID guessing and cross-account privilege escalation.
- Publish organizer notice, consent screens, data retention and deletion controls; ensure photo subjects' permissions are considered, not just the selfie submitter's. Obtain jurisdiction-specific privacy/compliance review before public launch; particularly for biometric data and minors.
- Provide photo removal requests, event deletion, Drive unlinking, and deletion of derivatives and embeddings; document backup expiration and purge schedule. Maintain operational audit logs without sensitive image data.
- **Proposed operational defaults (confirm before launch):**
  - *Private signed URL TTL:* 5–15 minutes for thumbnails/previews, shorter for originals, paired with an event `access_version` check so revocation invalidates new requests immediately while cached signed URLs expire promptly.
  - *Access-code abuse control:* salted hash at rest, rate limit per IP/session, temporary lockout after repeated failures, and instant invalidation on code rotation.
  - *Deletion & Drive revocation:* hide photo immediately from guest endpoints on delete/revoke; enqueue async purge of primary objects, thumbnails, watermarked derivatives, and `face_embeddings` within 24 hours; document encrypted backup expiry window (e.g., 30 days) in the privacy notice.
  - *Raw selfie & query embeddings:* delete raw selfie immediately after inference completes; expire transient search-job/result buffers within 15 minutes; exclude from logs, backups, analytics, and training.
  - *Drive disconnect:* stop future imports immediately; default to retaining already-imported authorized photos until photographer explicitly chooses to remove them, clearly disclosed in the UI.
- Accessible responsive layout, usable keyboard navigation, focus states, contrast, alt text where meaningful, screen-reader labels and clear progress/errors.
- No lookups of arbitrary strangers, cross-event identification or permanent selfie tracking.

## 12. QA and acceptance criteria

| Test | Pass condition |
|---|---|
| Photographer onboarding | Verified photographer signs up, signs in and creates/publishes an event. |
| QR | Scan on current iOS and Android camera; correct event opens. |
| Tenant isolation | Photographer A cannot view, edit, download, or connect resources belonging to B, including guessed IDs. |
| Admin | MFA-enabled admin can inspect global data, suspend accounts, moderate events, retry jobs, and audit actions. |
| Direct upload | 100 supported photos upload with status; transient failure retries and duplicates do not create extra photos. |
| Drive import | Authorized private folder imports existing photos; a newly added photo appears automatically, persists across page refresh, and becomes searchable after indexing. |
| Drive reliability | Revoked access, expired webhook, missed notification, pagination, folder update/removal and rate-limit errors handled; no unauthorized imports. |
| Guest gallery | Access settings enforced; lazy loading, previews, allowed downloads and updates work on mobile. |
| Face search | Consented test selfies return event-only likely matches; no-match, poor quality, multiple-face and indexing-pending states handled. |
| Sensitive data | Raw selfies/query vectors expire; deleted media's vectors/derivatives purge as stipulated; no sensitive analytics or logs. |
| Privacy | Private gallery blocked without authorization, even with valid selfie; expired/revoked access, rotated access codes, and old signed URLs rejected promptly; access-code brute force rate-limited. |
| Watermarks & downloads | Watermarked previews enforced when enabled; disallowed originals cannot be fetched; multi-photo download respects configured limit. |
| Performance | Run defined load tests, report p50/p95 and errors; validate targets or document revised limits before launch. |
| Analytics | QR-attributed traffic, estimated unique sessions, search and download counts are accurate under defined deduplication rules. |
| Accessibility | Responsive mobile layout, keyboard and screen-reader checks, usable camera denial fallback. |

## 13. Delivery phases and roadmap

Indicative solo-developer schedule using managed services and AI-assisted development: **15 working days plus integration, verification, and hardening contingencies**. Treat this as an optimistic pilot estimate; production readiness, Google OAuth verification, and privacy review commonly extend the schedule.

| Phase | Indicative window | Deliverables | Exit criteria |
|---|---|---|---|
| 1. Foundation | Days 1–3 | Auth, database, RBAC, admin and photographer shells, event creation, access controls, QR. | Two roles isolated; QR opens the correct event. |
| 2. Gallery | Days 4–6 | Direct uploads, media processing, storage/CDN, guest microsite, watermarking/download controls. | 100 uploads complete with retry and no duplicates; private access and download rules work. |
| 3. Drive integration | Days 7–9 | Drive OAuth/Picker, initial backfill, `changes.watch` notifications, reconciliation, live SSE updates. | New authorized image appears automatically; reconnect and missed-event recovery pass. |
| 4. Face search | Days 10–12 | Consent/camera UI, event-scoped detection/embeddings, threshold calibration, match/no-match states. | Consented search succeeds; zero cross-event results; low/no-match handling and selfie deletion pass. |
| 5. Release validation | Days 13–15 | Analytics, admin operations, audit trail, privacy deletion, load/security testing, pilot deploy. | End-to-end pilot passes; actual latencies and match quality recorded; no unresolved critical security issues. |

**Release gate:** Do not launch face search publicly until privacy/consent language, model commercial licensing, accuracy/bias evaluation, and access restrictions are validated. Use only consented pilot images during testing.

**After v0.1:**
- **v0.2:** Secure direct camera transfer (FTP/FTPS) for verified camera models, dedicated desktop watcher, improved operational tooling.
- **v0.3:** Multi-photographer teams, optimized burst ingest, optional hardware bridge, subscription and billing experiments.

## 14. Launch decisions and risks

| Decision / risk | Needed by | Notes |
|---|---|---|
| Brand name, hosting budget, peak guests/events, storage duration | Before Phase 1 | Drives hosting tier, CDN sizing, and pricing assumptions. |
| Backend stack (`FastAPI` vs. `TS`), auth provider, queue service | Before Phase 1 | Locks core scaffolding and worker deployment model. |
| Event access defaults, gallery visibility, watermark & bulk-download rules | Before Phase 2 | Default sensitive events to private with browse disabled. |
| Google OAuth scope (`drive.file` vs. `drive.readonly`), verification, quotas | Before Phase 3 | External Google approval/CASA review may add significant lead time. |
| Face model candidate, license, compute budget, FMR/FNMR thresholds | Before Phase 4 | Keep provider replaceable; never treat face similarity as authentication. |
| Concrete retention, backup purge SLA, selfie TTL, jurisdiction privacy review | Before public launch | Biometric and minor-consent rules vary by jurisdiction. |

Additional operational risks:
- Fast Drive sync depends on external availability; direct upload is the fallback and gives the platform more control over delivery latency.
- Admin control is broad but audited and does not include plaintext secrets or unnecessary access to biometric data.
- Monetization, custom camera tethering, and branding customizations beyond essential studio details remain deferred unless explicitly requested.

