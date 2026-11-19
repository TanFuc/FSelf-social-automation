# WF07 — Telegram review delivery

## Purpose
Deliver preview and action buttons; service poller handles callbacks.

## Trigger / endpoint
Every 30 seconds. `POST /ticks/approval` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → HTTP approval tick → summary. Callback handler not a second webhook.

## Detailed behavior
Outbox dedup, preview local/Telegram file_id, opaque callback token, user/chat/revision checks; record approval scope; edits new revision.

## Acceptance
Replay callback harmless; other user rejected; old button invalid after edit; approved snapshot hash exact.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
