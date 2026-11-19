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
| 015 | Multi-brand schema, single brand runtime | No hardcode; no SaaS complexity |

ADR changes require date, context, options considered, chosen decision, implications, rollback and owner decision when affecting cost/rights/publishing. Do not revive earlier Local S3 recommendation without explicit request.
