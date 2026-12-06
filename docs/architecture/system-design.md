# System architecture

## Container topology
```mermaid
flowchart LR
  O[Owner / Operator Browser] -->|HTTPS / Local| W[SaaS Frontend web/]
  W <-->|Session + CSRF /api/v1| S[Backend API & Workers app/]
  U[Owner Telegram] --> T[Telegram API cloud or local]
  T <-->|outbound polling| S
  S --> D[(PostgreSQL app schema)]
  S --> F[(Local persistent media directory)]
  N[n8n scheduler/orchestrator] <-->|private HTTP /internal/v1| S
  S --> P[FFmpeg / Sharp]
  S --> A[Gemini Free]
  S --> G[Quota guard + signer]
  G --> R[(Private R2 Standard staging)]
  S --> M[Meta API / Threads API]
  R -->|signed GET| M
  S --> T
```

Node service modular monolith: SaaS Web API (`/api/v1/*`), multi-brand/multi-account management, telegram polling, intake, keyword, batch, media, content, approval, scheduling, storage, publisher, cleanup, analytics. n8n Schedule Trigger calls internal endpoints for job stages; no large binary items in n8n. PostgreSQL durable queue, no Redis for MVP. Deployment Docker WSL2; existing n8n preserved. Local file system is NOT S3 server. R2 is the only cloud object store. No paid VPS, no inbound webhook required. Cloud Telegram polling uses getUpdates with offset stored in DB; local Bot API option for large files, not required for text/small media. Node worker does all provider calls, n8n is orchestration UI and schedules. Avoid duplicate scheduling both Node and n8n: one scheduler authority per stage; Node poller only ingress, private HTTP processors execute work once under leases.

**Backend / Frontend Separation (ADR-016):**
- **Backend (`app/`):** Node.js 24 TypeScript modular monolith serving `/api/v1/*` (SaaS API) and `/internal/v1/*` (n8n ticks), plus Telegram poller, media workers, AI prompt compiler/generator, quota guard, and social publishers.
- **Frontend (`web/`):** Dedicated TypeScript frontend project (separate `package.json`, build, unit/component tests, and Playwright responsive E2E tests), communicating with `app/` strictly over `/api/v1/*` (via reverse proxy / Vite / Next.js proxy in dev & Docker).

**Env vs SaaS Boundary (ADR-016):** `.env` configures only **Database**, **Telegram**, **R2**, and **core runtime/security baseline** (`INTERNAL_API_KEY`, `SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE`, `SAAS_SESSION_SECRET`, `TZ`, `MEDIA_ROOT`, `FILE_MAX_MB`, `DISK_MIN_FREE_GB`, `AI_MODE`). All **Brands** (1..N), brand profiles/keywords, **customizable posting prompts**, **Telegram-to-brand bindings**, and **Social Accounts** (1..N Facebook Pages, Instagram Professional, Threads, Facebook Personal manual packs) are created and managed dynamically in PostgreSQL via the SaaS Web UI.

## Trust boundaries
Inbound: outbound polling responses from Telegram, authenticated user allowlist, file payload untrusted. Internal: private Docker network, API key for n8n service-to-service, no host service port unless explicit loopback debug. External: Gemini receives sanitized facts only; Meta receives approved caption + signed media GET; R2 receives selected normalized media, never raw list of supplier conversations. DB stores opaque credential reference, not token plaintext. Provider credentials scoped and distinct.

## Data path
Telegram update → transaction insert event + asset descriptors + pending download job, advance offset only durable commit → stream file to `.part` → hash+probe → atomic rename → metadata READY → explicit /done seals batch after pending items settle → keyword validation → content generation → review/approval → schedule jobs → claim job → check fresh price/stock/rights/cost/capability → upload one canonical variant to R2 if required → create signed GET → create remote container/session → poll → publish → verify ID/permalink → release reference → delete R2 after grace → local expiration. Manual route does not touch R2.

## Isolation and failure
One provider adapter per platform; independent jobs and attempt histories; partial successes never rerun entire plan. External calls outside DB transaction; persist intent before side effects. Poll unknown outcomes, no blind retry. Leases and fencing. Local persistent file path references immutable SHA256, not Telegram URLs. R2 key can be recreated from local if staging expired and a new approved job remains valid. Do not assume Meta accepts all signed URL shapes; capability smoke test required.
