# Configuration specification

All env below are APPLICATION infrastructure/bootstrap config except documented n8n/PG settings. Per **ADR-016**, `.env` configures **only Database, Telegram, Cloudflare R2, and core runtime/security keys**. **Brands** (1..N), brand profiles/keywords, **Telegram-to-brand bindings**, and **Social Accounts** (multiple Facebook Pages, Instagram Professional, Threads, Facebook Personal manual packs) are **NOT** configured in `.env` — they are added and managed dynamically in PostgreSQL via the **SaaS Web UI**.

Bootstrap defaults dry-run, no paid operation. Pin exact versions after preflight. Validate env at startup, reject invalid booleans/numbers/unsupported features. `LIVE` and R2 activation separate approvals. No real keys in repository.

This table describes the target configuration. The [root template](../../.env.example) uses `R2_ENABLED=true` to request R2 with `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID_FILE`, and `R2_SECRET_ACCESS_KEY_FILE` left blank. Compose and the app default `R2_ENABLED` to `false` when the flag is absent. Requesting R2 reports its blocked status and cannot authorize writes until configuration, secret files, and staging preflight pass.

| Variable | Default | Notes |
|---|---|---|
| APP_ENV | development | dev/test/production |
| TZ | Asia/Ho_Chi_Minh | container timezone; DB timestamps UTC |
| DATABASE_URL | required | secret, app schema/social role |
| INTERNAL_API_KEY | required | high entropy, private network |
| SAAS_SESSION_SECRET | required (SaaS) | high entropy secret for SaaS web session signing |
| SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE | empty | path inside container to 32-byte master key for AES-256-GCM encryption of SaaS-added social account tokens |
| TELEGRAM_MODE | mock | mock/cloud_poll/local_poll |
| TELEGRAM_BOT_TOKEN | empty | secret |
| TELEGRAM_API_BASE | https://api.telegram.org | local override only allowlisted |
| TELEGRAM_ALLOWED_CHAT_IDS | empty | explicit allowlist; no wildcard |
| TELEGRAM_ALLOWED_USER_IDS | empty | deny by default |
| MEDIA_ROOT | /data/media | volume persistent |
| FILE_MAX_MB | 200 | app cap, cloud getFile cap smaller |
| DISK_MIN_FREE_GB | 5 | max with 15% |
| LOCAL_RETENTION_DAYS | 7 | protected refs exempt |
| AI_MODE | mock | mock/template/gemini_free |
| GEMINI_API_KEY | empty | secret, billing-disabled project |
| GEMINI_MODEL | empty | select after current pricing check |
| AI_MAX_DAILY_REQUESTS | 20 | app cap <= actual verified quota |
| AI_ALLOW_VISION | false | opt-in privacy |
| PUBLISH_MODE | dry_run | dry_run/semi_auto/full_auto (full only later) |
| META_API_VERSION | empty | verified pin |
| THREADS_API_VERSION | empty | verified pin |
| R2_ENABLED | false | request flag; live writes still require owner acceptance of residual risk and preflight |
| R2_ACCOUNT_ID / R2_BUCKET | empty | dedicated account/bucket preferred |
| R2_ACCESS_KEY_ID_FILE / R2_SECRET_ACCESS_KEY_FILE | empty | paths inside the container for future scoped credentials from a secret mount |
| R2_STORAGE_CLASS | STANDARD | no IA |
| R2_STORAGE_MAX_BYTES | 5000000000 | total account cap in app |
| R2_DAILY_UPLOAD_MAX_BYTES | 1000000000 | including retries/partials |
| R2_MONTHLY_CLASS_A_LIMIT | 300000 | app ceiling |
| R2_MONTHLY_CLASS_B_LIMIT | 3000000 | app ceiling incl reserve |
| R2_QUOTA_MAX_AGE_MIN | 60 | require fresh reconciled data; tune by actual telemetry lag |
| R2_SIGNED_URL_TTL_SECONDS | 14400 | per GET only, verify Meta fetch |
| R2_SUCCESS_GRACE_HOURS | 2 | after all refs released |
| R2_LIFECYCLE_DAYS | 3 | backup deletion rule |
| R2_ABORT_MULTIPART_DAYS | 1 | safeguard |
| FREE_ONLY | true | disable paid paths |
| FAIL_CLOSED_ON_QUOTA_ERROR | true | mandatory |
| JOB_MAX_RETRIES | 3 | safe transient only |
| JOB_LEASE_SECONDS | 120 | renew for long operations |
| MAX_PUBLISH_CONCURRENCY | 2 | cap per account 1 |
| MAX_MEDIA_CONCURRENCY | 1 | CPU/RAM guard |

Use .env locally or Docker secret files, never share actual .env with Work. Account tokens per account in local secrets keyed by credential_ref, or n8n credential storage if provider call implemented there; don't duplicate. No baked image secrets, no logging config dump. Write doctor command output presence only. On config change record revision; cost flags cannot be overridden by incoming caption. `ALLOW_PAID_SERVICES` is always false for this project.
