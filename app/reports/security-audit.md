# Security audit — updated 26/11/2026

Implemented safeguards: private chat/user allowlists before event ingestion; no raw Telegram message payload in `source_events`; strict structured parser; generated filenames; byte/disk limits; magic detection; Sharp pixel limit and metadata stripping; FFmpeg invoked with argument arrays; internal bearer comparison; provider modes forced to mock/dry-run; rights and exact approved-hash checks before dry-run jobs. Notification send uncertainty becomes `UNKNOWN` with no automatic resend. Docker app runs as nonroot. n8n exports contain no secret values and are inactive.

A targeted `rg` scan over `app/` for common Telegram token, AWS key, API key and signed-query patterns returned `NO_MATCH`. This is a limited pattern scan, not proof that every secret shape is absent.

Open risks: webhook preflight is unit-tested but not checked with a real bot; no callback-token flow or real notification delivery test; no retention purge or encrypted media/secret backup; no malformed-video/performance test; no comprehensive log canary scan or dependency vulnerability review; no production secret mount; and no live provider adapter security review. The isolated PostgreSQL schema restore passed, but full recovery remains untested. These gaps block live activation. The existing n8n, its credential store and its database were not inspected or changed.
