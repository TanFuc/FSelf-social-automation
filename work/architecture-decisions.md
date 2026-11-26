# Implementation ADRs — 20/11/2026

## ADR-016: Isolated app project beside existing n8n

- Context: n8n 2.43.5, PostgreSQL, MariaDB and Redis already run in WSL. Existing n8n image uses `latest` and its data must be preserved.
- Options: reuse existing database/network now; create another n8n; isolate service and PostgreSQL until integration review.
- Decision: use Compose project `social-automation` with its own PostgreSQL volume and private service network. No additional n8n instance and no change to existing containers.
- Implication: importable JSON is available, but existing n8n cannot execute new ticks until an approved network/credential integration. Rollback: stop only the new project, preserve volumes and audit them before removal.

## ADR-017: Strict dry-run config as code gate

- Context: R2 is pay-as-you-go without provider hard cap; Meta posting is irreversible externally.
- Decision: configuration schema accepts only `R2_ENABLED=false`, `PUBLISH_MODE=dry_run`, `FREE_ONLY=true`, `ALLOW_PAID_SERVICES=false`; AI cloud is unavailable. Synthetic quota reservations test logic but cannot enable R2.
- Implication: no live provider integration can be accidentally activated by `.env` alone. Future change requires implementing full guard/adapters/tests and owner approval. Rollback: restore this literal gate and stop affected jobs before any external mutation.

## ADR-018: Importable inactive workflows before execution-ready stages

- Context: the request requires 12 JSON exports, while stage implementation depends on further engineering and provider gates.
- Decision: export all 12 inactive, verify import on an isolated n8n 2.43.5, document unsupported endpoints, and forbid activation now.
- Implication: import success is artifact validation only. Rollback: remove only these new workflows from the isolated test container, already ephemeral; existing n8n remains untouched.

## ADR-019: Unknown Telegram send outcome requires review

- Context: Telegram `sendMessage` has no local transaction with PostgreSQL; a timeout after request transmission may mean the message was delivered.
- Decision: mark the outbox row `UNKNOWN` on send failure or lease expiry and do not automatically resend it. `/drafts` remains the manual review path.
- Implication: an owner may need to request the draft list if the notification result is unknown. Rollback: none required; reconciliation must check actual chat delivery before a deliberate retry.
