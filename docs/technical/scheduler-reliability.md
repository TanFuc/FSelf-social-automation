# Scheduling, job claiming, idempotency and retries

n8n Schedule Triggers tick in Asia/Ho_Chi_Minh, DB uses UTC. Scheduler converts LocalDateTime+brand TZ to instant. Acquire job with `SELECT ... FOR UPDATE SKIP LOCKED` on due eligible status, increment fence and lease expiry, commit. Only current lease holder may progress local state. Renew leases while transcode; long remote encoding handled as next_action_at rather than holding lease. Concurrency global 2 publishing, per account 1; account/day cap checked transactionally. Use durable notification outbox; Telegram notification failure does not change publish outcome.

At preflight validate approved revision/hash, active account, rights, valid stock timestamp, file, format capability, quota, publish mode, kill switch. If missing slot but before expiry reschedule respecting gaps; otherwise EXPIRED. Do not automatically publish after approval expiry. No burst on restart. R2 staging only at due job, not generation. Reuse stage if available for same variant; atomic add reference before use.

## Side effects
Store intent (attempt ID, phase, fingerprint, expected remote account, object key/remote ID) before remote mutation. If successful persist ID/state immediately; if connection loss after send and no response, mark UNKNOWN_OUTCOME, don't retry POST create/publish until reconcile. GET status safe retry within provider/read budget. Remote list may locate candidate but exact caption/media/time not conclusive; owner review when ambiguous. If remote terminal confirms not published, retry may be authorized with new attempt. If status conflicts or no read permission, do not assume failure. Never mark PUBLISHED from upload accepted or HTTP 200 alone. Provider idempotency parameters only where documented; local idempotency doesn't guarantee external exactly-once.

## Retry matrix
| Error | Action |
|---|---|
| DNS before request sent | safe bounded retry |
| Timeout after mutation sent | UNKNOWN_OUTCOME reconcile |
| 429 / provider rate limit | respect Retry-After, exponential jitter, pause if quota |
| 5xx read-only | bounded retry |
| 5xx mutation ambiguous | reconcile first |
| 401/403 auth | block account, reauthorize |
| Invalid media/permission | terminal or review, no unchanged retry |
| Expired URL before remote processing | reissue only after checking remote state/cost |
| Quota unknown | fail closed, not retry loop |

Default max 3 retries safe transient using delays 30s, 2m, 10m + jitter; provider Retry-After wins. Poll processing 30–60s initial, bounded by verified provider window and approved deadline; use next_action_at, not long Wait node. Deadline exceeded UNKNOWN/REVIEW (not auto resubmit). Store sanitized provider error code/subcode, HTTP status, phase, correlation ID; don't log request URL with query/token. Recovery sweeper identifies leases expired, reconciles existing intents and resets pre-effect jobs to queue. Scheduler cap low enough for small store. All live jobs disabled by default; DRY_RUN_COMPLETE means provider not invoked.
