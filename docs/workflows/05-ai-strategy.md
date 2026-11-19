# WF05 — Content strategy

## Purpose
Eligible sealed facts generate plan, decide candidate slots/platform formats.

## Trigger / endpoint
Every minute. `POST /ticks/generation (strategy stage)` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → HTTP generation with stage=strategy (contract extension validate) → summary. Worker stores plan; no publication.

## Detailed behavior
Load approved facts/history/platform capabilities, choose deterministic pillars/slots first, filter stale stock, prepare sanitized candidate list. AI call optional; same plan hash.

## Acceptance
No stale products; no duplicate plan on repeated tick; unsupported media intent skipped; empty inputs no fake draft.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
