# WF12 — Error handling

## Purpose
Capture workflow runtime failures; durable outbox alerts.

## Trigger / endpoint
Error Trigger + service alerts. `POST /events/n8n-error` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Error Trigger → Edit Fields (workflow_id/execution_id/error code redact) → HTTP error event → end. If service unavailable, sanitized n8n log and local health check. Configure as error workflow for 01–11.

## Detailed behavior
No recursion; dedup alert by code/scope/time window; no raw exception or tokens, no paid fallback; domain failures already DB events.

## Acceptance
Simulated n8n failure logged; token absent; repeated errors rate-limited; no recursion; error handler outage no publishing changes.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
