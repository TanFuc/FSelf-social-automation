# Implementation traceability — updated 26/11/2026

| Requirement | Code / artifact | Actual check | Status |
|---|---|---|---|
| FR01 strict Telegram intake | `app/src/intake.ts`, `keyword.ts`, `batches.ts`, migrations 001/005 | ST01/02/03/04/05/07/08/09/14/15 selected cases | PARTIAL |
| FR02 media | `app/src/media.ts`, migration 002 | Synthetic JPEG, MP4 and invalid binary integration | PARTIAL |
| FR03 deterministic keyword | `app/src/keyword.ts` | Five parser cases in unit suite | PARTIAL |
| FR04 content variants | `app/src/content.ts`, `content-schema.ts` | T35 four template variants; T11/T12 AI output boundary | PARTIAL; validator is not wired to Gemini |
| FR05 approval | `app/src/content.ts`, `approval.ts`, `intake.ts`, migrations 004/006 | T35 exact approval and outbox ambiguity | PARTIAL; no callbacks/revisions UI |
| FR06 scheduler | `app/src/content.ts`, migration 004 | T35 four unique dry-run jobs and future `run_at` held | PARTIAL; no live lease/slots |
| FR07/08 R2 | `app/src/quota.ts`, migration 003 | T17–T21 synthetic reservations | PARTIAL; R2 disabled |
| FR09–11 social APIs | None | NOT RUN | TODO |
| FR12 personal manual | Template draft only | NOT RUN | TODO |
| FR13 history/alerts/cleanup | `app/src/audit.ts`, migration 007 | WF12 sanitized error deduplication integration | PARTIAL; cleanup and alerts absent |
| NFR01 zero-cost safeguards | `app/src/config.ts`, `quota.ts` | Config unit + quota integration | PARTIAL; no provider guarantee |
| NFR02/03 limits | `app/src/media.ts` | Byte/magic/image and Linux video tests | PARTIAL; load/adverse media pending |
| NFR05 persistence | PostgreSQL migrations and event/cursor tests | Duplicate handling and isolated schema restore; full crash recovery NOT RUN | PARTIAL |
| NFR06 security/privacy | Allowlist, no raw event payload, safe defaults | Selected unit/integration | PARTIAL |
| WF01–12 | `app/workflows/production/*.json` | Isolated import 12/12, inactive test | PARTIAL; several routes absent |

No requirement is marked complete solely from a code file or importable workflow. See `app/reports/test-report.md` for exact commands and Git history for implementation commits.
