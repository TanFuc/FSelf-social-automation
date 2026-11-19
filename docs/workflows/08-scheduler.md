# WF08 — Content scheduler

## Purpose
Queue due approved revisions, enforce local slots and expiry.

## Trigger / endpoint
Every minute. `POST /ticks/scheduler` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule Asia/Ho_Chi_Minh → HTTP scheduler tick → summary.

## Detailed behavior
Transaction per account/day cap, check approval/rights/freshness, missed slot reschedule within expiry, unique job key, dry-run mode.

## Acceptance
VN date boundary correct; old inventory skipped; restart without burst; two concurrent tick no duplicates.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
