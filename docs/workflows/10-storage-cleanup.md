# WF10 — Storage cleanup

## Purpose
Remove eligible R2 stage objects and local expired files; rescue orphan reservations.

## Trigger / endpoint
Every 30 minutes; daily orphan sweep. `POST /ticks/cleanup` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → HTTP cleanup max_items=20 → summary. Daily sweep mode bounded.

## Detailed behavior
No active reference; grace 2h; confirm deletion before freeing bytes; lifecycle fallback 3d; local 7d unless ref/reusable. No IA.

## Acceptance
One failed platform keeps cloud asset; success all then cleanup; delete timeout keeps bytes reserved; history remains; R2 disabled no calls except explicit approved cleanup of prior objects.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
