# WF11 — Organic analytics (P1)

## Purpose
Read eligible post metrics with existing approved read permissions.

## Trigger / endpoint
Daily 09:00 GMT+7. `POST /ticks/analytics` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → tick analytics → summary. Disabled default until P1 approval.

## Detailed behavior
Store provider-specific metric names and sampled_at; no ads, no unapproved insights permissions, missing metrics null; quota/rate limits.

## Acceptance
Missing scope skipped + warning; no fabricated metrics; results not comparable blindly; no impact publish.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
