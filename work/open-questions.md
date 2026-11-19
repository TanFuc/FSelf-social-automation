# Open questions / assumptions (do not block mock implementation)

| Question | Default assumption / action | When needed |
|---|---|---|
| Work has direct access to user's WSL? | Assume no; deliver source and reproducible commands | Discovery |
| Existing n8n version/compose/network/db? | Preserve existing, inventory; use separate service/schema | Deploy |
| Telegram bot already created, webhook in use? | Use dedicated bot/polling; don't disrupt prior bot | Real intake |
| Video typically >20 MB? | Cloud polling default; local API/mounted inbox option | Real media |
| R2 account billing method / other usage / analytics? | R2 off until entire account scope verified + risk accepted | R2 live |
| User forbids any possibility of charge? | If yes, R2 permanently disabled; direct upload/manual fallback | R2 live |
| Gemini free tier project/model available and privacy consent? | mock/template until verified | AI live |
| Meta app and Page/IG/Threads IDs, scopes? | placeholders; owner OAuth locally, no token via chat | Meta live |
| Exact address, contact, order cutoff, delivery terms? | omit from captions until confirmed | Brand config |
| Rights to reuse vựa photos/videos? | require explicit approval; no unauthorized publish | Approval |
| Full-auto or semi-auto? | semi-auto after dry-run; full-auto opt-in later | Live release |
| Retention or backup drive? | local 7 days unreferenced; no cloud backup | Operations |

Do not ask settled questions again: Zalo manual, Telegram keyword, R2 only temporary, no S3 local, no OCR default, free-first, Facebook profile manual. Defaults for unknowns are safe and documented, not owner-confirmed facts. Do not contact external providers or create paid accounts without authorization.
