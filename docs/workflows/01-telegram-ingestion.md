# WF01 — Telegram ingestion

## Purpose
Service poller durably stores whitelisted updates; WF01 downloads queued files.

## Trigger / endpoint
Every 10–30 seconds. `POST /ticks/intake` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → Set max_items=20 → HTTP tick intake → IF accepted → summary. Independent service long polling handles update and callback auth.

## Detailed behavior
Dedup update ID; advance cursor after commit; choose file ID; enforce limits; store .part and SHA; assets received/downloaded. Album association persisted. If cloud cap exceeded, notify local inbox/Local API.

## Acceptance
Replay update twice creates one asset. Non-allowlisted update produces no download. Restart after cursor commit still downloads. Late album item handled; video >20 MB cloud blocks clearly.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
