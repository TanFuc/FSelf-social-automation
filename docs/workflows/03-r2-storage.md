# WF03 — R2 preflight / reconciliation

## Purpose
Reconcile quota ledger, orphan objects and unknown remote outcomes in bounded read-only stages. Actual staging belongs to WF09 JIT.

## Trigger / endpoint
Every 15 minutes; manual doctor. `POST /ticks/reconcile` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → Set max_items=10 → HTTP reconcile → IF result → summary. Manual doctor checks config without writes.

## Detailed behavior
When disabled no R2 requests; reconcile account scope usage and unknown upload/delete; mark stale guard, pause unsafe account; do not allocate public link.

## Acceptance
R2 disabled no calls; telemetry unavailable/stale blocks staging; unknown object preserved; usage mismatch kill switch.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
