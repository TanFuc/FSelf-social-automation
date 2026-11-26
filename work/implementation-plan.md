# Phased implementation plan

| Phase | Deliverable | Exit criteria |
|---|---|---|
| 0 Discovery | inventory, provider/version matrix, risk decisions | no unresolved scope/cost ambiguity in chosen mock architecture |
| 1 Foundation | compose, TS modular service, PG migrations, config validation, health, logger | boot local/mock, secrets absent, data persists |
| 2 Telegram/media | poller, durable cursor, ingestion, batch/keyword, FFmpeg/Sharp | T01–10 pass; synthetic files; no Zalo API |
| 3 AI/drafts/approval | models schema, Gemini mock/free/template, prompt registry, callbacks | T11–15 pass; revision controls; 4 variants |
| 4 scheduler/guard | queue, leases, account cap, quota ledger/reservation, R2 mock, cleanup | T16–22,T30–31 pass; R2 disabled default |
| 5 publisher adapters | FB Page, IG, Threads, personal manual, remote states | T23–29 pass mocks; independent jobs |
| 6 n8n | 12 importable inactive workflows, docs/credential map | T33/T35 pass on pinned n8n; no binary in execution |
| 7 operations | backup/restore, monitoring, kill switch, security, CI | T32/T34 pass; report all tests |
| 8 controlled live | owner-approved Telegram/Gemini/R2/Meta tiny tests per gate | no charges intentionally incurred; provider capabilities evidenced; unverified disabled |
| 9 handover | source ZIP/repo, logs, setup/runbook, known limits | acceptance signoff; full-auto deferred by default |

Sequence is dependency-driven, not a calendar commitment. Work may parallelize independent docs/test implementation but no publish before cost + approval gates. Each phase records changed files, commands, result evidence, blockers and next actionable task. Missing secrets not blocker to mocks. Do not modify running user machine unless authorized. Do not mark completed if artifact missing. If API mismatch update adapter/ADR and spec deviation note; no silent paid alternative. Review user open questions at phase 0 and only ask decisions needed for live setup.

## Mapping to attached 0–11 phase request (20/11/2026)

| Attached phase | Baseline phase | Current evidence |
|---|---|---|
| 0 documentation/environment | 0 discovery | Audits and provider matrix; API capability review incomplete |
| 1–2 foundation/database | 1 foundation | `app/`, Compose, migrations 001–007, health, pinned lockfile; isolated tests |
| 3–4 Telegram/media | 2 Telegram/media | Strict parser, DB batch, media workers; real bot/video pending |
| 5 AI/content | 3 AI/drafts/approval | Template drafts and approval; Gemini pending |
| 6 scheduler | 4 scheduler/guard | Dry-run scheduler; live reliability pending |
| 7 R2 | 4 scheduler/guard | Synthetic reservation core; R2 disabled |
| 8 publishers | 5 publisher adapters | Not started |
| 9 n8n | 6 n8n | 12 inactive importable JSON; execution incomplete |
| 10 security/recovery/E2E | 7 operations | Selected tests/audits; recovery incomplete |
| 11 deployment/handover | 8 controlled live + 9 handover | Mock handover only; live gates blocked |


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
