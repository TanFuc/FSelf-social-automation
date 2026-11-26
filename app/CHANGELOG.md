# Changelog

## 0.1.2 — 26/11/2026

- Added strict AI output allowlist validation and Telegram webhook preflight.
- Added sanitized, deduplicated n8n error events and additional synthetic R2 uncertainty tests.
- Added a reproducible Linux integration run with isolated PostgreSQL schema dump/restore; seven migrations, 12 unit cases and 12 Linux integration cases passed.
- Live providers and publishing remain disabled.
- Dry-run publishing now waits for each job's `run_at` timestamp; T35 tests a future job.
- R2 reservation idempotency rejects changed bytes, operations or period and blocks reuse after an uncertain outcome.

## 0.1.1 — 20/11/2026

- Added durable approval outbox; uncertain Telegram send remains `UNKNOWN` without blind resend.
- Tested a synthetic no-audio MP4 through FFmpeg normalization inside the Linux app image, plus six database migrations and nine integration cases.

## 0.1.0 — 20/11/2026

- Added pinned TypeScript/Node workspace, isolated Compose project, versioned PostgreSQL migrations and health endpoints.
- Added strict Telegram parser, durable batch/group/event state, album binding, correction and confirmation commands.
- Added media streaming, SHA-256 dedup, image normalization, bounded video transcoding code and rights gate.
- Added four template drafts, exact approval and dry-run jobs; added a synthetic, fail-closed R2 quota reservation core.
- Exported twelve inactive n8n workflows and added unit/integration tests.
- No live Telegram, Gemini, R2 or social publishing validation is claimed.
