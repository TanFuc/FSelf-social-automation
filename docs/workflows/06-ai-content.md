# WF06 — AI content generation

## Purpose
Generate platform caption variants from ready content plan.

## Trigger / endpoint
Every minute, offset from WF05. `POST /ticks/generation (draft stage)` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → HTTP generation with stage=draft → IF accepted → summary. Extend API schema with enum stage if WF05/06 separated.

## Detailed behavior
Reserve verified free AI budget; schema validate; allowlist media; deterministic quality rules; one repair max; cached input hash; save revisions.

## Acceptance
Four valid drafts or explicit skipped platform; invalid JSON and hallucinated media blocked; 429 no paid fallback; no supplier price.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
