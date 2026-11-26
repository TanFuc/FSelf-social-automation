# Test report — updated 26/11/2026

| Check | Command / environment | Result |
|---|---|---|
| Lint, typecheck, unit | `corepack pnpm check`, Windows Node 24.21.0 | PASS: ESLint, tsc, 12 unit cases |
| Windows DB integration | `powershell -ExecutionPolicy Bypass -File scripts/test-integration.ps1`, disposable PostgreSQL 16 | PASS: migrations 001–007, 12 cases; video SKIP because FFmpeg is in the Linux image |
| Linux media/integration | `bash scripts/test-linux.sh`, disposable PostgreSQL 16 and app image | PASS: migrations 001–007, 13 cases, including synthetic 5-second MP4 → H.264 720×1280 |
| Isolated schema restore | Same Linux script, `pg_dump -Fc` and `pg_restore -e` to a second disposable database | PASS: five selected table row counts match; media volume, secrets and full recovery NOT RUN |
| Mock E2E | Integration case T35, synthetic JPEG and four mock accounts | PASS: stream → normalize → rights → seal → 4 drafts → approve → 4 `DRY_RUN_COMPLETE` jobs; a future `run_at` job remained queued until due |
| Quota concurrency | Integration T17–T21 on disposable PostgreSQL | PASS: disabled/stale/unknown blocked; concurrent reservations capped; daily attempted upload persists; external read and uncertain upload fail closed; operation ID reuse with altered terms rejected |
| Compose syntax | `docker compose config --quiet` with synthetic local env | PASS |
| Docker image | `docker build -q -t social-automation-service:local .` in WSL | PASS, rebuilt by latest Linux script |
| n8n import | Isolated, network-disabled n8n 2.43.5 container, `import:workflow --separate` | PASS: 12 imported, no running instance modified |
| Video FFmpeg path | Synthetic blue MP4 in Linux Docker image, no audio | PASS; other codecs, malformed video and long-file limits NOT RUN |
| Existing n8n connectivity/execution | Existing n8n not modified | NOT RUN |
| Telegram/Gemini/R2/Meta live | No credentials or owner-approved live test | NOT RUN |
| Full recovery and 50-asset performance | No drill performed | NOT RUN |

Unit tests cover parser safety, strict caption rules, AI output allowlists, webhook preflight and inactive exports. Integration tests cover album ordering, duplicate updates, corrections, confirmations, rights, invalid binary, video normalization, dry-run E2E, sanitized error deduplication and quota reservations. This is partial coverage of ST01–ST15 and T01–T36; untested cases are not marked PASS.
