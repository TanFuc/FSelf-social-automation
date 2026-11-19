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
