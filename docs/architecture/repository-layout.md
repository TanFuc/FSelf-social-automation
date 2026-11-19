# Target repository layout (to be implemented by Work)
```text
social-media-automation/
  README.md AGENTS.md WORK_MASTER_PROMPT.md .env.example .gitignore
  compose.yaml
  docs/                   # preserve original spec; add implementation/ for evidence
  work/                   # implementation log, tracker, handover
  apps/service/
    package.json tsconfig.json Dockerfile
    src/
      config/ db/ http/ logger/ health/
      telegram/ intake/ keyword/ batches/
      media/ content/ approval/ scheduler/
      quota/ storage/ publisher/{facebook,instagram,threads,manual}/
      cleanup/ metrics/ audit/
    test/{unit,integration}/
  database/migrations/ seeds/
  workflows/              # actual n8n JSON exports; numbered 01–12, inactive
  prompts/ brands/ examples/
  scripts/                # setup, doctor, import-workflows, smoke, backup, restore
  tests/e2e/ fixtures/ mocks/
  data/                   # ignored, mounted, never ship user assets/secrets
    media/{incoming,raw,processed,previews,tmp}/
    backups/
```

Module interfaces: `TelegramTransport`, `MediaRepository`, `KeywordClassifier`, `ContentProvider`, `QuotaGuard`, `ObjectStager`, `SocialPublisher`, `JobRepository`. Provider-specific DTO separate from domain DTO. `SocialPublisher.create(job, mediaRefs)`, `.status(remoteRef)`, `.publish(remoteRef)`, `.verify(postRef)`, `.reconcile(attempt)`; Facebook photo publication may combine create/publish; adapter must declare effect boundary. `ObjectStager.stage(assetVariant)`, `.signGet(object, ttl)`, `.release(jobRef)`, `.cleanup()` all through guard. Test fake implementations for every external adapter.

Target code artifacts: package lock, compose pinned, env example, migrations, JSON schemas, SQL constraints/indexes, unit/integration/mock E2E, actual n8n exports, import instructions/version matrix, secrets procedure, automated cleanup test, backup and recovery scripts, no credentials or media shipped. Do not confuse this layout with existing implementation.
