# Task tracker — updated 26/11/2026

`IN_PROGRESS` means an artifact exists but the phase acceptance criteria are not all met. Detailed results: `app/reports/test-report.md` and `app/reports/final-acceptance.md`.

| ID | Task | Status | Dependency / requirement | Acceptance and actual evidence |
|---|---|---|---|---|
| W00 | Inventory, spec and provider check | IN_PROGRESS | Phase 0; G0 | Environment and spec audits written; official matrix preliminary; exact Meta/Gemini capability not verified |
| W01 | Compose, config, health | IN_PROGRESS | W00; G0 | Pinned image build, Compose syntax and isolated boot/health PASS; persistent deployment pending |
| W02 | Migrations, DB queue and auth | IN_PROGRESS | W01; FR01/06 | Migrations 001–007, isolated PG and schema restore PASS; live job leases, role split and full recovery pending |
| W03 | Telegram poller and batch | IN_PROGRESS | W02; FR01 | Durable event/cursor, album binding, correction/removal and webhook preflight unit tests PASS; real bot/callback pending |
| W04 | Media + keyword | IN_PROGRESS | W03; FR02/03 | Strict parser, JPEG, synthetic MP4 and invalid binary tests PASS; large-file/retention pending |
| W05 | AI schema and brand prompts | IN_PROGRESS | W04; FR04 | Four distinct template drafts in mock E2E; standalone AI output allowlist validator PASS; Gemini integration pending |
| W06 | Approval and revisions | IN_PROGRESS | W05; FR05 | Exact approval and durable outbox tested; edit/regenerate/callback/real send pending |
| W07 | Scheduler reliability | IN_PROGRESS | W06; FR06 | Unique dry-run jobs and due-time gate in mock E2E PASS; live leases, slots and crash recovery pending |
| W08 | R2 guard and cleanup | IN_PROGRESS | W02; FR07/08 | R2 hard disabled; synthetic transactional reservation, uncertainty and idempotency tests PASS; provider reconciliation/staging/cleanup pending |
| W09 | Facebook Page adapter | TODO | W07/W08; FR09 | No official API implementation or test |
| W10 | Instagram adapter | TODO | W07/W08; FR10 | No official API implementation or test |
| W11 | Threads adapter | TODO | W07/W08; FR11 | No official API implementation or test |
| W12 | Facebook personal manual pack | TODO | W05/W06; FR12 | Draft exists; media package/manual confirmation pending |
| W13 | Twelve n8n workflows | IN_PROGRESS | W01–W12; G1 | 12 inactive JSON import PASS on isolated n8n 2.43.5; R2/analytics/error endpoints absent |
| W14 | Security, monitoring, backup | IN_PROGRESS | W02/W08; G2 | Safe config, sanitized n8n error event and isolated schema restore PASS; media/secret recovery and security drill pending |
| W15 | Mock E2E/test report | IN_PROGRESS | W03–W08; T35 | 12 unit, 13 Linux integration, T35 photo/4 dry-run jobs and synthetic video PASS; full matrix pending |
| W16 | Approved live checks | BLOCKED | G3; owner account/approval plus implementation | No live calls or posts; do not start until all preceding gates pass |
| W17 | Handover | IN_PROGRESS | G4 | README, reports, workflow JSON and import command delivered; final acceptance pending |

Phase commits: `e57de8a` preserves the specification; `71e10c6` adds mock service, migrations, JSON and tests; `2e844aa` adds the approval outbox and Linux video test; `7571bd4` adds correction race tests and backup script. See Git history for later commits.
