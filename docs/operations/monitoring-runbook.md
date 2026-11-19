# Operations, monitoring and incidents

## Dashboard via Telegram /status
Report batches open/ready/review; queued/due/blocked/unknown jobs; per-platform published/manual; last poll/tick timestamps; local free disk; R2 enabled/policy, account scope, observed timestamp, bytes present/reserved, daily upload, A/B estimated and confirmed, last reconcile, orphan count; Gemini model/tier verified date, request counts; token status. Never show token/signed URL. `unknown` distinct from 0. Health endpoint liveness vs readiness; no billable provider probe in health loop. Daily summary at owner-configured hour; prevent notification spam.

## Alert thresholds
R2 storage warning 3 GB, block projected >5 GB; daily attempted upload >1 GB; request budgets 300k A / 3M B including reserve; unknown telemetry or discrepancy immediate pause. Disk <max(5 GB,15%) intake stop. AI quota exhausted pause generation. AUTH_EXPIRED disable account. Job UNKNOWN_OUTCOME immediate owner review. Media unavailable notify. Alert dedup per scope/code 30–60min; recovery notice. Do not request extra paid quota.

## Incident actions
| Incident | Triage / resolution |
|---|---|
| Unexpected R2 usage | pause writes and signed URL creation, inspect account dashboard and ledger, verify other buckets/credentials, revoke compromised creds, delete only safe stage objects, retain evidence, no resume until attribution confirmed |
| Telegram offline | verify poll cursor/lock, webhook conflict, token presence, network; replay durable queue, ask resend missing > retention |
| n8n down | restore service, no burst; leases expire, reconcile before new jobs |
| Meta timeout | read status using persisted ID; if unknown, hold and owner verify; no blind retry |
| Invalid token | disable specific account, owner reauth, verify identity/rights, resume only approved valid jobs |
| FFmpeg crash/disk full | stop intake, cleanup unreferenced tmp, verify file hash, recover safe job |
| AI outage | template/manual or wait; no paid fallback |
| Cleanup failed | keep bytes reserved, retry bounded, lifecycle fallback, alert |
| Bad post published | stop queue, owner reviews post/link; no automatic public deletion; document action |

## Logs
JSON fields ts, level, service, correlation_id, batch/job/attempt IDs, platform, state_from/to, reason_code, elapsed_ms, sanitized provider error. No bearer credentials, raw URLs, customer messages. Rotate local logs; DB audit events immutable. Error metrics by phase. Provide runbook commands `docker compose ps`, `logs --tail 100 social-service` with redaction, service doctor; never ask owner to paste unredacted logs.
