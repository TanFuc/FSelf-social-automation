# Architecture Decision Records (ADRs)

| ADR | Decision | Rationale / Trade-off |
|---|---|---|
| 001 | Manual Zalo download, Telegram input | No unofficial API/ban risk; one manual step |
| 002 | Node polling + n8n schedule | Outbound only; avoid HTTPS webhook and conflicts. Node durable offset. |
| 003 | PostgreSQL durable jobs | Avoid Redis/BullMQ infra until workload requires; transaction and constraints |
| 004 | Local directory + R2 JIT | No SeaweedFS/MinIO; R2 gives reachable URL, not permanent library |
| 005 | Private R2 Standard | Signed GET; public links/retrieval billing avoided; residual GET leak risk |
| 006 | Fail-closed cost | Availability secondary; provider cannot guarantee hard spending cap |
| 007 | URL-based publishing baseline | One media staging route across Page/IG/Threads; validate Facebook hosted protocol separately. Direct binary fallback adapter optional |
| 008 | Keyword-first, no OCR | Lower cost; user labels most trustworthy; explicit ambiguity |
| 009 | Gemini free-only / template fallback | No paid fallback; model and tier checked; free tier privacy caveat |
| 010 | Semi-auto + dry-run bootstrap | Review per revision/account; live gate |
| 011 | FB profile manual | Official publishing API unavailable for ordinary profiles; no cookies |
| 012 | Stream outside n8n | Avoid memory/base64 and enterprise external binary storage |
| 013 | Local files kept 7 days default | Retry / manual pack; protect active references; optional manual archival |
| 014 | Pin API & container versions | Prevent silent provider changes; test upgrade in staging |
| 015 | Multi-brand schema, single brand runtime | Superseded by ADR-016 (2026-12-06) |
| 016 | SaaS Web UI + dynamic multi-brand / multi-account runtime | Owner manages N brands & N social accounts via SaaS UI; `.env` limited to R2, Telegram, DB, and core security/runtime; encrypted DB credentials; fail-closed cost/publish gates preserved |

## ADR-016 (2026-12-06) — SaaS Web UI & Dynamic Multi-Brand / Multi-Account Management
- **Context:** Owner requires a SaaS website to actively add and manage multiple brands and multiple social accounts per platform (e.g., >1 Facebook Page, >1 Instagram Professional, >1 Threads, >1 Facebook Personal manual pack) instead of fixing `BRAND_SLUG` or single social accounts in `.env`. Environment config must be limited to R2 (`R2_ENABLED=true`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID_FILE`, `R2_SECRET_ACCESS_KEY_FILE`), Telegram, Database, and core runtime/security keys.
- **Options considered:**
  1. Keep single-brand `.env` and spin up one container stack per brand/account.
  2. Split into separate microservices for auth, brands, and publishers.
  3. Keep the modular monolith backend (`app/`) + PostgreSQL source of truth, paired with a **separated frontend (`web/`)** communicating over `/api/v1/*`, storing brands, brand configs, **customizable posting prompt templates**, Telegram chat bindings, and N-to-N social accounts (with encrypted credentials) in PostgreSQL.
- **Decision:** Option 3. Cleanly separates Backend (`app/`) and Frontend (`web/`) for independent UI development, responsive polish, and testing, while keeping backend as a single modular monolith (no unnecessary microservices).
- **Implications & Risks (requires owner review):**
  1. **Encrypted Social Credentials:** Since social tokens are added via SaaS UI rather than `.env`, tokens MUST be envelope-encrypted at rest (AES-256-GCM) using a master key file (`SAAS_CREDENTIAL_ENCRYPTION_KEY_FILE`), write-only in API, and never exposed in logs, prompts, or UI.
  2. **SaaS Web Authentication:** Web UI mutates brands, accounts, prompts, and approvals; requires authenticated sessions + CSRF protection + role checks (`owner`/`operator`).
  3. **Prompt Safety Boundary:** User-editable posting prompts on the website only customize brand/platform tone, structure, and CTA style. System-level safety rules (strict JSON output contract, `media_ids` validation, no invented price/address/stock, no secret injection) remain locked in backend code (`prompts/output-contract.md`) and cannot be overridden by web prompts.
  4. **Telegram Multi-Brand Routing:** Without `BRAND_SLUG` in `.env`, Telegram chats must bind to brands in DB (`telegram_chat_bindings`) or switch explicitly via `/brand <slug>`.
  5. **Zero-Cost & Publish Gates Unchanged:** `FREE_ONLY=true`, `ALLOW_PAID_SERVICES=false`, `PUBLISH_MODE=dry_run` default, explicit revision+account approval, account allowlist, and R2 preflight/quota guard remain mandatory.
  6. **n8n Licensing:** Self-hosted internal/owner SaaS operation only; do not resell n8n execution as a commercial multi-tenant SaaS.
- **Rollback:** Disable SaaS Web UI routes, keep DB schema, and fall back to Telegram-only operation with DB-configured default brand.

ADR changes require date, context, options considered, chosen decision, implications, rollback and owner decision when affecting cost/rights/publishing. Do not revive earlier Local S3 recommendation without explicit request.
