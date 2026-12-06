# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: to be chosen when UI implementation begins, constrained to local / self-hosted deployment (Docker Compose / WSL2) alongside the existing Node.js 24 TypeScript (`app/`), PostgreSQL, and n8n Community stack.

## Users

- **Primary user:** Shop owner / solo operator managing daily social media publishing (starting with **Tiệm Cá Lưới Sài Gòn** in Gò Vấp, Ho Chi Minh City), working in Vietnamese on desktop and mobile web alongside their Telegram workflow.
- **Future users:** Operators managing additional brands on the same self-hosted hub (multi-brand architecture where each social account belongs to a brand).

## Product Purpose

**FSelf-social-automation** is a local-first Social Media Automation Hub that turns raw product photos/videos and structured metadata into platform-tailored social drafts, semi-auto approvals, and scheduled posts across Threads, Facebook Page, Instagram Professional, and a manual publishing pack for Facebook personal profiles.

This internal SaaS operator web UI complements the Telegram bot by letting the owner dynamically add and manage **multiple brands** and **multiple social accounts per platform** (more than 1 Facebook Page, Instagram Professional, Threads, and Facebook personal manual pack per brand), preview drafts and media, review/edit/approve revisions per target account, inspect schedules (GMT+7), monitor job status/history/errors, and check cost/quota guard state without leaving local self-hosted boundaries. `.env` is reserved strictly for Database, Telegram, R2, and core runtime security keys — never brands or social accounts.

## Positioning

Unlike cloud SaaS social schedulers or paid AI content suites, FSelf-social-automation is local-first, fail-closed on cost and publishing safety (`FREE_ONLY=true`, `R2_ENABLED=false`, `PUBLISH_MODE=dry_run` by default), uses PostgreSQL as the single source of truth, enforces deterministic structured intake (`v1.1` `/new` → `KEY: VALUE` → `/done`), and binds every approval to an exact content revision and target account.

## Operating Context

- **Daily workflow:** Operator manually selects fresh fish photos/videos from Zalo → sends structured albums/media + `KEY: VALUE` captions to private Telegram bot → local FFmpeg/Sharp media processing → deterministic keyword classification → Gemini Free API generates per-channel drafts → operator previews, edits, and approves → durable scheduler dispatches in `Asia/Ho_Chi_Minh` (GMT+7; UTC in DB) → dry-run or gated live publish (with manual copy/media pack for Facebook personal).
- **Environment:** Self-hosted on the owner's local Windows + WSL2 Docker machine; no mandatory public ingress; private chat whitelist and local secrets only.
- **Current maturity:** Backend service (`app/`), PostgreSQL migrations, and 12 n8n workflow JSONs run in local mock/`dry_run` mode; real Telegram, Gemini, R2, Meta, and Threads credentials are not yet enabled.

## Capabilities and Constraints

- **Additive surface:** Original PRD (`docs/product/requirements.md`) scoped MVP to Telegram-only; this internal web UI is an operator surface alongside Telegram (not a public website or commercial multi-tenant SaaS).
- **Zero-cost & fail-closed guards:** `FREE_ONLY=true`, `R2_ENABLED=false`, `PUBLISH_MODE=dry_run` by default. Unknown/stale quota blocks execution. No paid fallbacks, no Infrequent Access, no blind retries on unknown publish outcomes.
- **Data integrity:** PostgreSQL is the sole source of truth (never n8n static data). Never invent metadata, pricing, inventory, supplier details, or customer reviews.
- **Media & storage limits:** Local workspace with 5 GB or 15% free disk reserve (whichever is greater); 1–50 assets per batch default (100 max); 200 MB internal file limit (20 MB Telegram cloud download limit); stream binary (no base64 video in DB/n8n/AI).
- **Publishing rules:** Real publishing requires explicit approved revision + account allowlist + live flag + capability check. Facebook personal profile is manual pack only (no unsupported automation).
- **Time & localization:** All DB timestamps in UTC; all operator UI schedules and cutoffs displayed in GMT+7 (`Asia/Ho_Chi_Minh`). Stock expires at 23:59 local unless owner sets an earlier cutoff.
- **Security & privacy:** Never expose tokens, signed URLs, or secrets in UI, logs, or LLM prompts. Only owner-provided media with confirmed usage rights may be published.

## Brand Commitments

- **Active brand (pilot):** Tiệm Cá Lưới Sài Gòn (`tiem-ca-luoi-sai-gon`, Vietnamese, `Asia/Ho_Chi_Minh`) — fresh sea fish caught by net from Central Vietnam, serving Gò Vấp families and busy buyers with cleaning, packing, freezing, and delivery on confirmation.
- **Voice & content rules:** Friendly, honest, low-emoji (max 2 emojis), no robotic ad copy, Threads may use Gen Z tone; prices hidden by default (`price: false`); real owner-supplied photos only; never mention competing brands.
- **Multi-brand separation:** Brand configuration (`brands/<slug>/`) stays decoupled from application code so new brands can be added without hardcoding names, accounts, or tokens.

## Evidence on Hand

- Product & technical specs: `README.md`, `AGENTS.md`, `docs/product/requirements.md`, `docs/product/keyword-system.md`, `docs/product/content-strategy.md`, `docs/architecture/`, `docs/technical/`, `docs/workflows/`.
- Brand config: `brands/tiem-ca-luoi-sai-gon/brand-profile.md`, `brands/tiem-ca-luoi-sai-gon/keyword-dictionary.md`.
- Working mock backend & migrations: `app/src/`, `app/database/migrations/`, `app/workflows/production/`, and verification reports in `app/reports/`.
- **Absences (do not fabricate):** Store street address, hotline, exact order cutoff time, shipping zones/fees (`TODO owner verify`); live social account handles/metrics; real customer testimonials or reviews.

## Product Principles

1. **Fail-closed safety over convenience:** Cost guards, quota checks, dry-run defaults, and explicit revision approvals must remain visible and impossible to bypass accidentally.
2. **Zero invented facts:** Every displayed product attribute, price, stock state, media item, and publish status comes strictly from verified operator input or PostgreSQL state.
3. **Human-in-the-loop clarity:** Make it fast to inspect per-channel drafts, compare revisions, spot invalid intake groups or stale stock, and approve or hold with confidence.
4. **Local-first, low-friction operation:** Designed for a busy solo operator in Vietnamese on both desktop and mobile web, complementing Telegram without duplicating or fighting it.
5. **Brand-agnostic core:** Keep brand identity, accounts, and channel limits data-driven rather than hardcoded into the UI.

## Accessibility & Inclusion

- Primary UI language: Vietnamese (`vi`), with clear local GMT+7 (`Asia/Ho_Chi_Minh`) timestamps and status labels.
- Mobile-friendly, low-tap operator workflows (per NFR-07) so the owner can review and approve drafts quickly on a phone as well as desktop.
