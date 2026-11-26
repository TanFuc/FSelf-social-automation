# Specification audit — 20/11/2026

The source package contains 66 baseline files. `AGENTS.md` and `docs/product/keyword-system.md` control this implementation; loose caption examples are superseded. The implementation uses a modular service under `app/`, its own PostgreSQL schema and Compose project, and the existing n8n only as a future orchestrator. This is the repository-layout adjustment allowed by the attached request; it avoids creating many empty package directories.

## Contract mapping

| Contract | Current implementation | Gap |
|---|---|---|
| `/new` → structured caption per album/single → `/done` | DB-backed parser, batch/group/event state, explicit correction/removal/cancel, seal snapshot | Real bot smoke test, callback buttons, notification outbox, late-arrival edge cases |
| Media | Streaming Telegram getFile path, byte cap, SHA-256, magic check, Sharp image profile; synthetic FFmpeg video test | Real provider media, local Bot API, retention/cleanup, broader format matrix |
| PostgreSQL source of truth | Five versioned migrations, parameterized queries, isolated integration tests | Full model, migration restore drill, role separation |
| Four platform drafts | Deterministic template variants, exact draft approval and durable notification outbox | Gemini Free adapter, output JSON schema, edit/regenerate, callback buttons and real delivery test |
| Scheduler/publish | Approved mock accounts create independent dry-run jobs | Durable live leases, stock/frequency policy, official provider adapters and verification |
| R2 guard | Transactional synthetic reservation checks and disabled runtime flag | Provider telemetry/reconciliation, GB-month projection, staged object lifecycle and adapter |
| n8n | Twelve inactive JSON exports importable on observed n8n 2.43.5 | Several endpoints absent; no existing n8n integration or activation |

## Decisions and conflicts

The attached request asks for zero-cost protection and complete live publishing. The design itself states that R2 has no guaranteed hard spending cap; the safe path keeps `R2_ENABLED=false` and all live providers disabled. No price, inventory, credential, account ID or Meta API version was invented. Live capability and billing gates remain open. See `work/architecture-decisions.md` and `docs/implementation/provider-matrix.md`.

The 12 workflow exports are importable artifacts, not evidence that all 12 stages execute successfully. Only intake, media, batch, generation, approval, scheduler and dry-run publishing endpoints have code. Some workflows intentionally return 404 if activated now. They must remain inactive until missing endpoints and stage checks are implemented.
