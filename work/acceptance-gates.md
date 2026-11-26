# Acceptance gates / release checklist

## G0 — safe bootstrap
- [ ] All docs read; provider versions pinned; decisions and deviations recorded.
- [ ] Mock/dry_run default, R2 off, no billing changes; no secret in repo.
- [ ] Environment inventory completed or clearly unavailable; no destructive deployment.

## G1 — functional mock
- [ ] Durable intake/album/keyword, media normalized and dedup.
- [ ] 4 platform-specific drafts, explicit skip support; tested no internal price/false facts.
- [ ] Approval exact revision/account, scheduler no duplicates, stale stock blocked.
- [ ] Workflow JSON imports pinned n8n; credentials placeholders; inactive at export.

## G2 — safety and cost
- [ ] Account-wide quota risk understood and approved or R2 off.
- [ ] Guard tests T17–22/T30 pass, no chargeable calls on unknown/stale/disabled.
- [ ] Lifecycle and cleanup ref protection, no early release, quota persistence restart.
- [ ] AI free-only verified or template fallback, no paid fallback.
- [ ] Logs redact tokens/signed URLs, allowlist verified, media rights enforced.
- [ ] Recovery unknown mutation no blind retry; backup restore tested.

## G3 — live per provider (separate owner consent)
- [ ] Telegram authorized chat, real small file, large file path test if needed.
- [ ] Gemini project Free eligibility checked; privacy consent.
- [ ] R2 owner acceptance residual charge risk; actual account quota + analytics capability; tiny synthetic upload/signed GET/cleanup verified. If exact $0 required, leave disabled.
- [ ] Page/IG/Threads identity/permissions/version and format capability verified.
- [ ] One explicit owner-approved real test post per enabled adapter; verify ID/status/permalink and R2 cleanup (if used).
- [ ] FB profile manual package works; no auto publish.

## G4 — handover
- [ ] Source, compose, migrations, tests, actual JSON, pinned env/example, setup scripts, recovery runbook.
- [ ] PASS/FAIL/NOT RUN report with evidence and remaining blockers.
- [ ] Owner understands machine must remain running, quotas can change, hard spending cap not guaranteed.
- [ ] Semi-auto default; full auto only after explicit owner signoff and demonstrated stable runs. No forced live activation to meet deadline.

## Current implementation review — 26/11/2026

G0–G2 and G4 remain **PARTIAL**; G3 remains **BLOCKED**. The checkboxes above intentionally remain unchecked until each full criterion has evidence. See `app/reports/final-acceptance.md` and `work/task-tracker.md`.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
