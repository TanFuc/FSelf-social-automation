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

Copy `.env.example` to `.env` locally. Set a new password in both `SOCIAL_POSTGRES_PASSWORD` and `DATABASE_URL`, a random `INTERNAL_API_KEY`, and `BRAND_SLUG`. Keep the safety flags as shipped. Then, from WSL in `app/`:

```bash
docker compose config --quiet
docker compose build
docker compose up -d postgres social-service
docker compose exec -e BRAND_NAME='Your local brand name' social-service node dist/scripts/seed-brand.js
docker compose ps
```

`social-service` has no published host port. `readyz` stays unhealthy until the brand is seeded. Volumes are separate under Compose project `social-automation`; stopping services with `docker compose stop` preserves them. Do not use `down -v`. The existing n8n is not connected to this network or modified.

Before applying new migrations to a persistent app database, make an app-schema backup in an existing private directory with `bash scripts/backup-db.sh /path/to/private/backups` from WSL. The script refuses an absent directory and existing target file. Media files and secrets require separate owner-controlled backup; restore has not yet been drilled, so do not use this as the only recovery plan.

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
