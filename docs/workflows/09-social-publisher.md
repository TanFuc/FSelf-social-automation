# WF09 — Social publisher

## Purpose
Advance due jobs through preflight, R2 stage, remote create/poll/publish/verify; manual FB path.

## Trigger / endpoint
Every 30–60 seconds. `POST /ticks/publishing` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → HTTP publishing max_items=2 → IF result → summary. All provider calls inside service, platform switch adapter there.

## Detailed behavior
Claim/fence; guard reserve; stream file; sign GET; create and save remote ID; poll; publish only ready & approved; reconcile ambiguous outcomes; save permalink; notification outbox. Text/manual no R2.

## Acceptance
Mock FB hosted upload, IG Reel, Threads video/photo, carousel; URL fetch smoke live separately; timeout after publish no repeat; independent outcome and refs.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
