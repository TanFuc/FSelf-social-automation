# Internal API v1 (service-to-service)

Base `http://social-service:8080/internal/v1`; private network only. Header `Authorization: Bearer <internal-key>`; `X-Correlation-ID`; mutation `Idempotency-Key` where applicable. Reject missing/invalid auth, body size > 256 KiB; never accept arbitrary filesystem paths or external URLs. Server-generated IDs. JSON schema strict, additionalProperties false for input. Responses `{"ok":true,"data":{...},"correlation_id":"..."}` or `{"ok":false,"error":{"code":"QUOTA_UNKNOWN","message":"...","retryable":false},"correlation_id":"..."}`. 400 invalid; 401/403 auth; 404 unknown; 409 conflict/revision; 422 unsupported; 429 local budget; 503 provider/unavailable. Long work returns 202 or stage tick reports counts, not large binaries.

| Method/path | Request summary | Response / effect |
|---|---|---|
| GET /healthz | none | service liveness; no secrets |
| GET /readyz | none | DB/local disk readiness; provider health separately |
| POST /ticks/intake | max_items default 20 | process durable downloads |
| POST /ticks/media | max_items default 5 | probe/normalize assets |
| POST /ticks/batches | max_items default 10 | seal eligible batches |
| POST /ticks/classification | max_items default 10 | deterministic classifier |
| POST /ticks/generation | max_items default 2; stage: strategy or draft | generate draft plan/revision |
| POST /ticks/approval | max_items default 10 | deliver preview notifications (outbox) |
| POST /ticks/scheduler | max_items default 10 | queue approved due revisions |
| POST /ticks/publishing | max_items default 2 | advance one remote stage per job |
| POST /ticks/cleanup | max_items default 20 | R2 refs cleanup & local expiry |
| POST /ticks/reconcile | max_items default 10 | unknown/upload/ledger recovery |
| POST /ticks/analytics | max_items default 10 | optional metrics (P1) |
| GET /quota | none | account scope, freshness, estimated/reserved/observed |
| GET /jobs/:id | none | state, next action, sanitized error, verified permalink |
| POST /drafts/:id/approve | revision, actor_ref, approval_scope | approval record; authorized Telegram path preferred |
| POST /jobs/:id/cancel | reason | reject if unsafe after external intent |
| POST /control/pause | scope, reason | persist kill switch and audit |
| POST /control/resume | scope, evidence_ref | preflight; no bypass |
| POST /events/n8n-error | workflow_id, execution_id, error_code | redacted error audit (do not send raw context) |

Tick response example `{"claimed":2,"advanced":1,"blocked":1,"next_due_at":"2026-11-19T05:30:00Z"}`. Tick worker processes bounded time (target 15–30s) and writes retry schedule to DB. Long FFmpeg work may be delegated to bounded service worker with durable lease, not wait for n8n HTTP. If request times out, next tick reconciles lease, not re-execute external effect blindly. Prevent overlapping tick claims with DB SKIP LOCKED and fencing. No endpoint signs arbitrary paths, returns creds, takes payment setting, or enables live publishing remotely without owner authorization.

Error codes: INVALID_INPUT, UNAUTHORIZED_CHAT, KEYWORD_MISSING, RIGHTS_UNCONFIRMED, STOCK_EXPIRED, MEDIA_UNSUPPORTED, DISK_LOW, AI_QUOTA, AI_INVALID_OUTPUT, R2_DISABLED, QUOTA_UNKNOWN, QUOTA_EXCEEDED, SIGNED_URL_UNVERIFIED, AUTH_EXPIRED, PLATFORM_LIMIT, REMOTE_PROCESSING, REMOTE_REJECTED, UNKNOWN_OUTCOME, CLEANUP_PENDING, MANUAL_REQUIRED. Retryability depends phase and effect certainty; do not retry everything 5xx.

---

# SaaS Web API v1 (`/api/v1`)

Base `/api/v1` (served by `social-service` or behind local reverse proxy). Authenticated via HttpOnly Secure/SameSite session cookie + CSRF token for all state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`). Never expose `social_account_credentials` plaintext, raw signed R2 URLs, or internal secrets in any response.

| Method/path | Purpose | Notes / Guardrails |
|---|---|---|
| POST /api/v1/auth/login | Authenticate SaaS owner/operator | Rate-limited; sets HttpOnly session cookie |
| POST /api/v1/auth/logout | Revoke current session | Clears cookie + revokes `saas_sessions` row |
| GET /api/v1/auth/me | Current user & role | Returns user id, role, never secrets |
| GET /api/v1/brands | List all brands & summary counts | Supports N brands; no `.env` brand dependency |
| POST /api/v1/brands | Create new brand | Validates unique slug, timezone (`Asia/Ho_Chi_Minh`), profile & keyword dictionary |
| PATCH /api/v1/brands/:id | Update brand profile, voice, limits, keyword dictionary | Versioned optimistic lock; audited |
| GET /api/v1/brands/:brandId/social-accounts | List social accounts for brand | Supports N accounts per platform; masks credentials (`has_credential`, `expires_at`, `last_verified_at`) |
| POST /api/v1/brands/:brandId/social-accounts | Add social account (Facebook Page, IG, Threads, FB Personal) | Validates unique `(platform, external_id)`; `publish_mode` defaults `dry_run`, `allowlisted` defaults `false` |
| PATCH /api/v1/social-accounts/:id | Update display name, slots, daily limit, enabled, publish_mode | Enabling `semi_auto` requires verified credential + allowlist + owner confirmation |
| PUT /api/v1/social-accounts/:id/credentials | Store/rotate OAuth or Page access token | Write-only; envelope-encrypted (AES-256-GCM) in `social_account_credentials`; audited |
| POST /api/v1/social-accounts/:id/verify | Run provider capability & token check | Updates `capability_snapshot` and `last_verified_at`; never logs token |
| POST /api/v1/social-accounts/:id/revoke | Revoke stored credential & disable live publish | Immediate fail-closed stop for account |
| GET /api/v1/brands/:brandId/prompts | List prompt templates & active versions | Supports brand-default, per-platform, and per-account prompt overrides |
| POST /api/v1/brands/:brandId/prompts | Create/update prompt template (creates new immutable version) | Validates allowed placeholders only; blocks secret/system-override injection |
| POST /api/v1/prompts/:templateId/rollback | Rollback active prompt to a previous version | Records audit log; does not alter already-approved drafts |
| POST /api/v1/prompts/:templateId/preview | Dry-run preview prompt with sample sanitized facts | Runs in mock/template mode or bounded free-tier preview; never publishes |
| GET /api/v1/telegram/bindings | List Telegram chat-to-brand bindings | Shows `bot_alias`, `chat_id`, `brand_id`, `is_default` |
| PUT /api/v1/telegram/bindings | Bind/switch Telegram chat default brand | Must reference allowlisted `TELEGRAM_ALLOWED_CHAT_IDS` |
| GET /api/v1/brands/:brandId/batches | List intake batches & input groups | Shows validation errors, media count, stock expiry |
| GET /api/v1/brands/:brandId/drafts | List drafts & revisions per target account | Supports filtering by status (`NEEDS_APPROVAL`, `APPROVED`, `SCHEDULED`, `PUBLISHED`) |
| PATCH /api/v1/drafts/:id | Edit draft caption / target media ordinal | Creates new `revision` + `content_hash`, invalidating prior approvals |
| POST /api/v1/drafts/:id/approve | Approve specific draft revision for target account | Records `approvals` row bound to `(draft_id, approved_hash, account_id)` |
| POST /api/v1/jobs/:id/cancel | Cancel queued/pending job | Rejected if external publish intent already in-flight |
| GET /api/v1/brands/:brandId/schedule | Calendar view of queued/published jobs (GMT+7) | Displays local GMT+7 slots; DB stores UTC |
| GET /api/v1/system/status | R2, Quota Guard, Disk, Telegram, AI mode status | Read-only; shows `R2_ENABLED`, quota freshness, kill switches |
