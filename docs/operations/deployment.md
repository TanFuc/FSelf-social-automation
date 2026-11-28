# Local deployment runbook (implementation target)

## Inventory before changing anything
On WSL `uname -a`, `docker version`, `docker compose version`, `docker ps`, `docker network ls`, `df -h`; inspect existing n8n compose/version/volumes and DB ownership without reading secrets into chat. Work cloud environment may not see user's WSL; output commands for user instead of claiming it deployed. Back up existing n8n data and encryption key before changes. Choose project name `social-automation`, separate volumes/database/schema, resource caps. Do not override existing `localhost:5678`; attach n8n container to private external network using compose change after approval or create separate instance only if owner chooses. Prefer Linux WSL filesystem rather than slow Windows mount for working files; optional inbox mount read-only. Preserve old data.

## Target services
`postgres` persistent DB app role; `social-service` Node TS image with FFmpeg/Sharp, nonroot, mounted media volume; existing `n8n` (or separate compose profile) with HTTP calls private network; optional `telegram-bot-api` profile local, pinned image/build and shared path. No exposed DB ports; service port internal only; n8n UI loopback or existing owner config. No public webhook required with polling. Use healthchecks, restart unless-stopped, resource-aware concurrency. Pin images to tested tags/digests, lockfile. No S3 local, Redis, VPS. App time zone configured and host time sync checked (signed URLs sensitive to clock).

## Sequence to execute once source exists
1. From the repository root in WSL, copy the root `.env.example` to `.env` and set the local keys, password and brand values. Keep provider flags mock/disabled. Run `docker compose config --quiet`, `docker compose build`, and `docker compose up -d postgres social-service`. Follow [app/README.md](../../app/README.md) for the current mock setup.
2. Run migrations with app migration role, seed brand config, `doctor --mock`, unit/integration/mock E2E. Verify volumes persist after restart. Inspect local logs redact.
3. Connect n8n to private network; import inactive workflow JSON; configure internal service bearer credential, timezone, error handler; test manual trigger, activate only approved schedule stages. Ensure no conflict with existing Telegram webhook/bot.
4. Owner creates bot and starts chat, whitelist IDs; enable cloud polling; smoke test text/one small image. Local API profile only if necessary and verified migration. Test preview/approval using dry-run.
5. Enable Gemini Free after owner verifies no billing and privacy policy. Test small request; 429 pauses. If not available use template.
6. R2 owner accepts residual billing risk and verifies entire account quota; configure private bucket lifecycle/API token; smoke test tiny synthetic media with cap; test signed GET and Meta fetch. R2 remains off if not verified.
7. Configure Meta app/account auth separately; run read-only identity/capability checks. Owner gives explicit test post approval for specific account/content. Enable semi_auto with one channel, verify status and cleanup, then expand. Full auto out of MVP until owner approves gate.

## Rollback
Pause global publishing and poller, stop service (keep volumes), deactivate only new n8n workflows. Restore backed up compose/config; do not run `docker compose down -v` on existing stack. Reconcile already submitted remote actions before restarting. Clean R2 eligible objects with scoped token after checking refs; revoke unused creds. Document every change and status. No destructive commands without owner confirmation.
