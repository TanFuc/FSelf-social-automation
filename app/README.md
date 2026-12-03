# Social Media Automation Hub — implementation status

This repository contains a **safe mock implementation**, not a live publishing deployment. The service defaults to Telegram mock input, template drafts, dry-run jobs, and R2 disabled. Do not activate the n8n exports yet: several stage endpoints and all live provider adapters remain incomplete. See `reports/final-acceptance.md`.

## Local checks

On Windows PowerShell with Node 24, Corepack, WSL Ubuntu and Docker:

```powershell
cd app
corepack pnpm install --frozen-lockfile
corepack pnpm check
powershell -ExecutionPolicy Bypass -File scripts/test-integration.ps1
```

For the FFmpeg/video case, compile with `corepack pnpm build` on Windows, then run `bash scripts/test-linux.sh` from `app/` in WSL. It builds the app image, runs Linux integration cases, and drills schema dump/restore in a second disposable database. It starts only disposable test containers/network; it does not attach to the existing n8n or PostgreSQL.

The integration script starts and stops **only its own disposable PostgreSQL container** on loopback port 55432. It never touches the existing `postgres` or `n8n` containers. If that port is occupied, it fails without modifying the occupant.

## Isolated mock service

Run Compose from the repository root in WSL. Copy the root `.env.example` to `.env` and set `SOCIAL_POSTGRES_PASSWORD`, the same password in `DATABASE_URL` (URL-encoded if needed), a random `INTERNAL_API_KEY`, `BRAND_SLUG`, and `BRAND_NAME`. If you have a legacy `app/.env`, transfer its settings locally into the root file and keep the database password that the existing volume uses. The root Compose configuration reads the root file when run from the repository root. Keep `TELEGRAM_MODE=mock` for local testing.

```bash
docker compose config --quiet
docker compose build
docker compose up -d postgres social-service
docker compose exec social-service sh -c 'node dist/scripts/migrate.js && node dist/scripts/seed-brand.js'
docker compose ps
```

`social-service` has no published host port. `readyz` stays unhealthy until the brand is seeded. Volumes are separate under Compose project `social-automation`; stopping services with `docker compose stop` preserves them. Do not use `down -v`. The existing n8n is not connected to this network or modified.

The seed command checks migrations again so it can run while the service starts. The root template lists settings wired to the current Compose stack. Planned settings are tracked in [the configuration spec](../docs/technical/configuration.md).

Media stays in the local `social_media` volume at `/data/media`. The root template requests R2 with `R2_ENABLED=true` and leaves the account, bucket and secret file paths blank. The startup log reports `r2_status=blocked_missing_config` with those blanks. Even with the fields filled, writes remain blocked until the staging worker, account usage reconciliation and cleanup are connected. The JPEG R2 adapter supports streaming PUT and signed GET in isolated tests. WF03 and WF10 are inactive exports with unimplemented service endpoints.

Before applying new migrations to a persistent app database, run `bash app/scripts/backup-db.sh /path/to/private/backups` from the repository root in WSL. The script uses the root Compose configuration and `.env`. The isolated restore drill covered the database schema and data. Back up media, configuration, and secrets separately.

## Strict Telegram input

The implemented parser expects `/new`, a caption with `SP: ...` and optional `TAG: ...` on each photo/video or homogeneous album, then `/done`. Corrections use `/tag G001` plus a full replacement caption or reply to the receipt. `/remove G001` and `/cancel <batch UUID>` require a second `confirm` command. `/rights <batch UUID> confirm` records the operator's media rights assertion. `/drafts` shows template captions and `/approve <draft UUID>` approves one exact draft/account. The mock scheduler creates dry-run jobs only.

Cloud Telegram polling is coded but has not been tested with a real bot. It requires explicit chat and user allowlists and must not run alongside a webhook for the same bot. Do not set `TELEGRAM_MODE=cloud_poll` until the bot, webhook status, network and owner authorization are verified. The cloud download limit is 20 MB; local Bot API support is not implemented.

## n8n exports

Twelve JSON files are in `workflows/production/`, all inactive. They imported successfully into an isolated n8n 2.43.5 test container. They have an unresolved `Social Internal Bearer` credential reference. The workflows call `http://social-service:8080` and require n8n to join the service's private network after reviewing the existing n8n deployment. The current n8n instance was not changed.

After the remaining stage endpoints are implemented and checked, an operator can copy the files into their n8n container and run:

```bash
n8n import:workflow --separate --input=/path/in/container/to/workflows/production
```

Import does not activate them. Do not activate scheduling/publishing until the acceptance gates pass. Backup the existing n8n database and encryption key before any real import or network change.
