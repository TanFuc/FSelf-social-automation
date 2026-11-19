# Test plan / acceptance matrix

Run unit (pure functions), DB integration in isolated PG, service mocks for all external APIs, synthetic files for FFmpeg/Sharp, n8n import and mock E2E. Record command, environment/version, result, artifact (redacted). No claims live pass without actual approved test. Default all tests no network; provider contract tests explicitly enabled, separate from CI, no credentials in fixtures. R2 test only approved tiny asset within guard; no paid simulation calls. Fake clock/timezone and deterministic fixtures.

| Test ID | Scenario | Expected |
|---|---|---|
| T01 | whitelisted private text/photo/video, duplicate update | correct ingest once, persistent offset |
| T02 | unauthorized chat/user, callback replay | no download/action, audit safe |
| T03 | Telegram album 3 items late caption, /done race | settle then seal, correct association |
| T04 | conflicting keyword, no keyword, 4/6 unknown unit | review no invented details |
| T05 | raw 85k supplier price, #noprice | sanitized AI payload, no price output |
| T06 | cloud >20MB; local path outside root | clear reject/fallback; no path escape |
| T07 | SHA collision by same bytes across different dates | retain distinct semantic asset, physical dedup |
| T08 | corrupt file, huge pixels, executable | rejected, no FFmpeg crash propagated |
| T09 | rotate metadata, valid 9:16 MP4, landscape | compatible output, no fish crop; verify metadata |
| T10 | interrupted ffmpeg/disk full | no READY partial, recover lease |
| T11 | AI valid four-platform JSON | schema verified and saved drafts |
| T12 | AI invalid JSON, unknown media, invented facts | at most one repair then review |
| T13 | AI 429/paid model/no billing proof | pause or template, zero paid calls |
| T14 | approval revision then edit, stale button | revoked approval, no old publish |
| T15 | stale inventory, local midnight, missed slot | expire/reschedule safely, no yesterday's 'today' |
| T16 | same account concurrent scheduler | one job per revision, caps enforced |
| T17 | R2 disabled/unknown account usage | no PUT/sign, manual fallback |
| T18 | 4.9GB + concurrent 80MB reservations | one allowed, one blocked |
| T19 | daily bytes/requests caps, deletion | no reset of cumulative counters |
| T20 | telemetry lag, external read spike, other bucket | fail closed; alert; no quota zero assumption |
| T21 | PUT timeout ambiguous | reservation held, reconcile, no duplicate staging |
| T22 | signed GET expiration/range/HEAD mismatch | method-aware validation; no public fallback |
| T23 | Page multi-photo partial create/Reel host upload | known IDs resume, verify post only |
| T24 | IG photo/Reel/container status error | no publish before ready; error correct |
| T25 | Threads text/image/video/carousel mixed capability | correct payload/order; no R2 for text |
| T26 | publish response lost, 5xx after send | UNKNOWN_OUTCOME, reconcile not retry |
| T27 | Meta 401/403/429 | account block or bounded wait, no paid fallback |
| T28 | independent platform partial failure | successes not repeated, active refs protected |
| T29 | manual Facebook pack | no API publish, MANUAL_READY/confirmation |
| T30 | R2 deletion timeout/lifecycle lag/active refs | no premature release; recover restage safely |
| T31 | restart after claimed/remote intent | fence and reconcile correctly |
| T32 | prompt injection, unsafe link, secret scan | no tools/actions, no secrets/log leaks |
| T33 | n8n workflow JSON import/inactive/credentials | correct version mapping, no raw binary |
| T34 | backup restore with mock | history intact, stale quota blocked |
| T35 | dry-run E2E synthetic Telegram batch | drafts/approval/scheduled mock states, zero external mutations |
| T36 | actual approved provider tiny media tests | separate opt-in; verify IDs/permalinks and cleanup; NOT RUN until approved |

Performance targets (local hardware dependent): no base64 video in DB/n8n, bounded memory via streaming, 1 transcode at once, 2 publish jobs global, mock 50-asset batch stable; measure peak RAM/disk and queue backlog. Security tests scan repository/logs for dummy canary token, signed URL, supplier price. Test PostgreSQL crash/concurrency with real transactions, not only mocks. CI default no live tokens/network. Live approval exact post/account/time; allow manual cleanup by owner. Report PASS/FAIL/BLOCKED/NOT RUN only.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.

Run ST01–ST15 from keyword-system.md as required P0 intake tests; record independent PASS/FAIL/BLOCKED/NOT RUN.
