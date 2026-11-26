# Provider capability matrix — evidence checked 19–20/11/2026

| Provider | Official evidence / observed version | Implemented and tested | Still unresolved |
|---|---|---|---|
| Telegram Bot API | [Official Bot API](https://core.telegram.org/bots/api), `getUpdates` and `getFile`; cloud download maximum 20 MB | Parser and synthetic ingestion/download tests | Real bot, webhook state, large-file local API, callbacks |
| Cloudflare R2 | [Pricing](https://developers.cloudflare.com/r2/pricing/), [signed URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [lifecycle](https://developers.cloudflare.com/r2/buckets/object-lifecycles/) | Synthetic reservation core only; R2 disabled | Account-wide usage/analytics, billing window, signed GET with Meta, cleanup, residual risk acceptance |
| Gemini | [Official pricing](https://ai.google.dev/gemini-api/docs/pricing) | No cloud call; template mode only | Billing-disabled project, exact Free model and quota, privacy consent |
| n8n | Existing local version 2.43.5 observed by CLI | Twelve inactive exports imported on isolated same-version container | Existing instance integration, stage execution, credential/network setup; current instance uses mutable `latest` image |
| Facebook Page / Instagram / Threads | [Meta official Facebook collection](https://www.postman.com/meta/facebook/overview), [Instagram collection](https://www.postman.com/meta/instagram/overview), [Threads collection](https://www.postman.com/meta/threads/overview) | No API call; dry-run only | Exact Graph/API version, account identity, permissions, format/status endpoints, rate limits, signed URL fetch |

No token presence implies permission. No provider account or paid capability was enabled. Before implementing live adapters, record exact API version and endpoint-specific capability tests here. Official pages can change; links are source starting points, not evidence of live behavior.
