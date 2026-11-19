# Official source register and verification checklist

Research date: 19/11/2026. Sources consulted for design: Cloudflare pricing/lifecycle/presigned URLs, Telegram Bot API, official Meta Postman Facebook/Instagram/Threads, Gemini pricing and n8n binary docs. Other URLs below are starting points for implementation; they are not proof of live testing. Recheck on implementation date before using any version, limits, permissions or pricing. Record exact date, version, excerpt/URL, verified capability, and unresolved discrepancy. Official docs win over historical examples, subject to owner cost constraints.

| Provider | Documentation | Verify |
|---|---|---|
| R2 | https://developers.cloudflare.com/r2/pricing/ | Standard allowance, account scope, billing calculation, operation classes |
| R2 | https://developers.cloudflare.com/r2/buckets/object-lifecycles/ | expiry lag, multipart cleanup |
| R2 | https://developers.cloudflare.com/r2/api/s3/presigned-urls/ | signature method, TTL, endpoint |
| R2 | https://developers.cloudflare.com/r2/ | analytics, token permissions, limits, S3 API coverage |
| Telegram | https://core.telegram.org/bots/api | getUpdates, getFile, album/callback, cloud caps |
| Telegram local | https://github.com/tdlib/telegram-bot-api | local mode setup, migration, shared path |
| Gemini | https://ai.google.dev/gemini-api/docs/pricing | free model, privacy, paid terms |
| Gemini | https://ai.google.dev/gemini-api/docs/rate-limits | actual project limits |
| Gemini | https://ai.google.dev/gemini-api/docs/structured-output | schema support |
| n8n | https://docs.n8n.io/ | current Community license/nodes, Docker/config/credentials |
| n8n binary | https://docs.n8n.io/hosting/configuration/environment-variables/binary-data/ | binary modes; external storage paid feature not needed |
| Facebook | https://www.postman.com/meta/facebook/overview | official publishing collections, Reels hosted upload |
| Facebook | https://developers.facebook.com/docs/graph-api/ | Graph version/permissions, Page publishing docs |
| Instagram | https://www.postman.com/meta/instagram/overview | official Login flows, content publishing |
| Instagram | https://developers.facebook.com/docs/instagram-platform/ | media specs, container status, limits |
| Threads | https://www.postman.com/meta/threads/overview | publishing endpoints, carousel |
| Threads | https://developers.facebook.com/docs/threads/ | permissions, lifecycle, API changelog |

R2 limits observed on pricing page: 10 GB-month, 1M Class A, 10M Class B Standard monthly, free Internet egress. Lifecycle deletion asynchronous. Signed URL method-specific. Cloud Telegram download 20 MB; local mode different. Official IG example requires URL accessible to Meta. Facebook Reels supports hosted or local upload. These facts underpin design; signed URL actual compatibility, account permissions and quotas remain untested. Do not silently assume access to Meta developer docs if blocked; official Postman examples plus approved smoke tests; unresolved feature disabled.
