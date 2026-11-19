# WF04 — Batch sealing and classification

## Purpose
Seal /done requested batches, classify keyword deterministic.

## Trigger / endpoint
Every 30 seconds. `POST /ticks/batches then /ticks/classification` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → tick batches → IF ok → tick classification → summary. No AI for default classifier.

## Detailed behavior
Check album settle and pending downloads; snapshot revision; parse aliases/tags, rights/stock/price privacy; conflict review; no OCR.

## Acceptance
Caption late applied to correct album; missing keyword review; ambiguous sizes not invented; price suppressed.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
