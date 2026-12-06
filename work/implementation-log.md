# Implementation log

19/11/2026 — design baseline prepared. No runtime implementation, Docker launch, external credential setup, n8n import, or live publish performed. Official source register included. R2 risk policy: disabled by default, no absolute hard spending cap guaranteed. All coding phases pending.

## Entry template
- Date/time / phase / task ID:
- Environment and versions:
- Goal and decisions:
- Changed files / commit:
- Commands actually run:
- Result PASS/FAIL/NOT RUN/BLOCKED and redacted evidence:
- Deviations / blockers / risk:
- Next action / owner decisions needed:

## 19/11/2026 — discovery and mock foundation

- Goal: inspect all source files and local environment; establish safe code base without touching existing n8n/PostgreSQL.
- Environment: Windows Node 24.21.0; WSL Docker Engine 29.8.1, Compose 5.5.1; existing n8n 2.43.5 and PostgreSQL 16 observed. No live credential values read.
- Changed: initialized Git and committed original 66-file specification as `e57de8a`; created `app/` modular TypeScript service, migrations, Docker Compose, tests and inactive workflows (later committed as `71e10c6`).
- Actual checks: parser unit tests PASS; isolated PostgreSQL migration/integration tests PASS; Docker image build PASS; isolated n8n import reported 12 workflows imported. Initial `pnpm install` with `tsx` hit ignored esbuild build scripts; replaced tsx with compiled Node tests, then install/check passed.
- Blockers: no real bot/Meta/Gemini/R2 credentials or authorization; existing n8n preserved. Next: complete mock E2E, audits and full test run.

## 20/11/2026 — mock E2E, guard tests and handover evidence

- Goal: complete a reviewable dry-run slice and record precise remaining gaps.
- Changed: five migrations; strict Telegram batch/group commands; streamed media, Sharp/FFmpeg pipeline; template drafts, exact approval and dry-run jobs; synthetic R2 quota reservations; 12 inactive n8n JSON; ESLint/TypeScript/test scripts; app README and reports. Code commit `71e10c6`.
- Commands actually run: `corepack pnpm check` (PASS: lint, typecheck, 8 unit); `powershell -ExecutionPolicy Bypass -File scripts/test-integration.ps1` (PASS: migrations 001–005, 8 integration, disposable PostgreSQL); `docker build -q -t social-automation-service:local .` (PASS); `docker compose config --quiet` with synthetic env (PASS); isolated `n8n import:workflow --separate --input=/input` (PASS 12/12, n8n 2.43.5). No real provider API calls or posts.
- Observed failures fixed: integration test initially claimed synthetic assets from another test file; intake test cleanup now isolates its records, and rerun passed. No unresolved test failure in the reported commands.
- Blockers: several workflow endpoints, live adapters, provider verification, video/backup/security drills and account-specific billing checks remain. Next: finish notification/outbox and video tests; implement provider and recovery gates before any live activation.

## 20/11/2026 — approval outbox and Linux video test

- Goal: make WF07's mock stage durable and exercise the FFmpeg path inside the built Linux image.
- Changed: migration 006 `telegram_outbox`, approval tick and uncertain-send state; T35 checks outbox behavior, and T09 uses a generated five-second blue MP4. Code commit `2e844aa`.
- Actual checks: `corepack pnpm check` PASS (lint, typecheck, 8 unit); isolated Windows PostgreSQL script PASS (migrations 001–006, 8 integration); `docker build -q` PASS (image `sha256:bf29b24b...`); isolated Docker network plus PostgreSQL and app image PASS (migrations 001–006, 9 integration, including H.264 720×1280). Test containers and network were stopped/removed after the run. No existing service was changed.
- Risk/blockers: real Telegram send and callbacks, broader media formats, live provider adapters and recovery remain untested. Next: complete remaining endpoint/provider gates and backup/restore before live use.

## 26/11/2026 — strict boundary, audit event and isolated restore

- Goal: validate the newer migration and strict input/cost boundaries, then test a PostgreSQL schema restore without touching the existing stack.
- Changed: migration 007 and sanitized n8n error event endpoint; standalone AI output validator; webhook preflight; additional quota uncertainty tests; reproducible Linux integration/restore script; updated reports and tracker. Code commit `afe53dc`; documentation is a separate diff.
- Actual checks: `corepack pnpm check` PASS (lint, typecheck, 12 unit); Windows `scripts/test-integration.ps1` PASS (migrations 001–007, 11 integration, 1 video SKIP); WSL `bash scripts/test-linux.sh` PASS (migrations 001–007, 12 integration including H.264 MP4). The Linux script dumped the disposable `social` schema and restored it into a separate disposable database; five selected table row counts matched. Test container/network were removed by the script. No existing n8n or PostgreSQL service was modified.
- Limits: the isolated drill checked schema data only, not media volume, secret store or full disaster recovery. Real Telegram/Gemini/R2/Meta/Threads calls and posts remain NOT RUN. No n8n workflow was activated.
- Next: complete remaining mock endpoints, callback UX, job recovery, provider adapters and account-specific cost/permission gates before any live activation.

## 26/11/2026 — scheduled dry-run due-time gate

- Goal: ensure the dry-run worker does not complete a job before its `run_at` timestamp.
- Changed: `app/src/content.ts` now requires `run_at<=now()` when claiming a queued job; the T35 integration case holds one job in the future and later releases it.
- Actual checks: `corepack pnpm check` PASS (12 unit); Windows disposable PostgreSQL script PASS (migrations 001–007, 11 integration, one Linux-only video SKIP). The future job remained queued until its due time was moved to the past. No external provider was invoked.
- Remaining: this verifies only the mock worker's due-time gate. Slot selection, live leases and crash recovery remain open.

## 26/11/2026 — R2 reservation idempotency boundary

- Goal: prevent an existing operation ID from authorizing changed quota terms or a retry after an uncertain upload.
- Changed: `app/src/quota.ts` compares period, bytes and operation counts for existing reservations and returns a conflict on mismatch; only an unchanged `RESERVED` row is idempotently accepted. Added integration cases for changed size, changed period and `UNKNOWN` state.
- Actual checks: `corepack pnpm check` PASS (12 unit); Windows disposable PostgreSQL PASS (migrations 001–007, 12 integration, one video SKIP); WSL Linux script PASS (13 integration including synthetic MP4) and isolated schema restore PASS (five table counts match). No R2 API call or actual upload occurred.
- Remaining: the quota module remains synthetic and R2 disabled; account telemetry, provider reconciliation and cleanup are not implemented.

## 28/11/2026 — root environment configuration

- Goal: use one local configuration file for the app Compose stack and its backup script.
- Changed: merged the supported settings into the root `.env.example`, removed the duplicate app template and moved Compose to the root with build context `app/`. The project and volume names are preserved. Added root ignore rules and updated setup and backup instructions.
- Checks: root Compose validation and a disposable Compose smoke test passed. The container used root brand settings, ignored a conflicting `app/.env`, retained mock and dry-run flags, and returned HTTP 200 from `/readyz` after seed. The backup script generated and validated a schema archive against the disposable database. The documented seed command now runs the migration check first after the smoke test exposed a startup race.
- Windows integration initially failed because the seal tests used Windows time against PostgreSQL timestamps from WSL. The fixtures now use the database clock. Rerun passed lint, typecheck, 12 unit tests and 12 Windows integration tests, with one FFmpeg case skipped. Existing deployment volumes were outside the disposable test project.

## 03/12/2026 — R2 upload audit

- Traced the root template, Compose, config validation, media store, publisher, quota ledger and n8n exports. Media stays on the local volume and publishing ends in dry-run. The quota ledger is exercised with synthetic data. WF03 reconciliation and WF10 cleanup have no service handlers, and the code has no R2 upload or signing adapter.
- Clarified the current and planned settings in `.env.example`, `app/README.md`, and `docs/technical/configuration.md`. A live upload still requires the adapter, account-wide usage reconciliation, staging and cleanup, and the account and owner checks in the spec.
- Checks: `git diff --check` and `corepack pnpm check` passed, including 12 unit tests. R2 was reviewed from source without calling the provider.

## 03/12/2026 — R2 JPEG transport for production preparation

- Added a streaming Standard-class PUT adapter and local signed GET generation in `app/src/r2.ts`, using pinned AWS SDK packages. The PUT uses an explicit checksum, deterministic staging key and conditional create, and returns UNKNOWN on failure without an SDK retry.
- `corepack pnpm check` passed lint, typecheck and 15 unit tests. `bash scripts/test-linux.sh` passed the Docker build, seven migrations, 13 isolated integration tests and PostgreSQL restore drill. R2 tests used a fake HTTP handler.
- The adapter has no runtime caller. Before production, complete durable staging, account usage and request reconciliation, cleanup, secret mounts and the approved account-specific smoke test. No Cloudflare change or live deployment was made.

## R2 requested with blank settings

- Set `R2_ENABLED=true` in the root template and left the account, bucket and secret file paths blank. Compose passes these values to the service. The startup log distinguishes a disabled request, missing settings and a staging worker that is not ready. The flag does not authorize writes.
- Verified the rendered Compose environment preserves the blank fields and dry-run mode. Lint, typecheck and 16 unit tests passed. The Windows integration run passed 12 tests, with the FFmpeg test skipped. No existing deployment or Cloudflare account was modified.


## 06/12/2026 — Phase S0 (DESIGN.md) & Phase S1 (SaaS Migrations 008–010 + Env Refactor)

- **Branch:** `feat/saas-s0-s1-foundation`
- **Goal & decisions:** Execute approved ADR-016 Phase S0 (`DESIGN.md` design system) and Phase S1 (PostgreSQL migrations 008–010 for multi-brand/multi-account/encrypted credentials/prompt templates, plus env refactor removing `BRAND_SLUG`/`BRAND_NAME` from `.env` and `docker-compose.yml`).
- **Changed files:**
  - Specs & Design System: `DESIGN.md`, `PRODUCT.md`, `.impeccable/config.json`, `docs/INDEX.md`, `docs/architecture/decisions.md`, `docs/architecture/system-design.md`, `docs/product/requirements.md`, `docs/product/saas-web-spec.md`, `docs/technical/configuration.md`, `docs/technical/data-model.md`, `docs/technical/api-contract.md`, `work/saas-implementation-plan.md`.
  - Env & Compose: `.env.example`, `docker-compose.yml`.
  - Migrations & Backend: `app/database/migrations/008_saas_brands_and_bindings.sql`, `009_encrypted_social_credentials.sql`, `010_prompt_templates.sql`, `app/src/config.ts`, `app/src/index.ts`, `app/src/intake.ts`, `app/scripts/seed-brand.ts`.
  - Tests: `app/tests/unit/config.test.ts`, `app/tests/integration/intake.test.ts`, `app/tests/integration/media.test.ts`, `app/tests/integration/saas-migrations.test.ts`.
- **Commands actually run:**
  - `cd app; npm run check` → PASS (ESLint, `tsc --noEmit`, 17/17 unit tests).
  - `powershell -ExecutionPolicy Bypass -File app/scripts/test-integration.ps1` → PASS (disposable PostgreSQL, migrations 001–010 applied cleanly, 15/16 integration tests passed, 1 Linux-only FFmpeg test skipped, 0 failed).
  - `docker compose config --quiet` (WSL, synthetic env without `BRAND_SLUG`) → PASS (`COMPOSE_OK`).
- **Risks / remaining:** R2 remains fail-closed (`blocked_missing_config` / `blocked_not_ready`) and `PUBLISH_MODE=dry_run` locked. No live provider calls made.
- **Next action:** Phase S2 — SaaS Backend API (`/api/v1/*`), AES-256-GCM credential encryption module, auth/CSRF middleware, and prompt compiler/preview endpoints.


## 06/12/2026 — Phase S2 (SaaS Backend API /api/v1/*, AES-256-GCM Encryption, Auth/CSRF & Prompt Engine)

- **Branch:** `feat/saas-s2-backend-api` (branched from `feat/saas-s0-s1-foundation`)
- **Goal & decisions:** Implement the full SaaS Backend API (`/api/v1/*`) in `app/` with zero new runtime dependencies (pure Node.js 24 `node:crypto` + `pg` + `zod`), covering HttpOnly session auth + CSRF, AES-256-GCM write-only social credential encryption, dynamic N-brand & N-account-per-platform management, prompt template versioning/sanitizer/rollback/dry-run preview, Telegram chat bindings, draft revision edit/approval, GMT+7 schedule, and system guard status.
- **Changed files:**
  - Migration: `app/database/migrations/011_saas_approval_actor.sql` (`approvals.saas_user_id`, `jobs` `CANCELLED` state).
  - Backend modules: `app/src/crypto.ts`, `app/src/saas-auth.ts`, `app/src/prompts.ts`, `app/src/saas-service.ts`, `app/src/saas-router.ts`, `app/src/server.ts`, `app/src/index.ts`.
  - CLI bootstrap: `app/scripts/seed-admin.ts`.
  - Tests: `app/tests/unit/crypto.test.ts`, `app/tests/unit/prompts.test.ts`, `app/tests/integration/saas-api.test.ts`.
- **Commands actually run:**
  - `cd app; npm run check` → PASS (ESLint, `tsc --noEmit`, 23/23 unit tests).
  - `powershell -ExecutionPolicy Bypass -File app/scripts/test-integration.ps1` → PASS (disposable PostgreSQL, migrations 001–011 applied cleanly, 16/17 integration tests passed, 1 Linux-only FFmpeg skip, 0 failed).
- **Risks / remaining:** Live provider token verification calls (`verifySocialAccount`) run in safe `dry_run_preflight` mode until live adapters & owner approval gates are enabled. R2 writes remain fail-closed.
- **Next action:** Phase S3 — Separated Frontend (`web/` with React + Vite + TypeScript + DESIGN.md tokens) for Login, Brand Management, Multi-Account Social Hub, Prompt Editor & Telegram Bindings.
