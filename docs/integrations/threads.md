# Threads adapter

Host `https://graph.threads.com/{VERSION}`; use Threads token/user ID, not Page token. Confirm current path/version in official docs. Text posts require no R2. For images/videos use signed URL fetched by Meta.

```http
POST /{threads-user-id}/threads
media_type=VIDEO
video_url=<signed GET URL>
text=<approved caption>
```
Image uses media_type=IMAGE, image_url; text media_type=TEXT with text. Persist creation ID; poll `GET /{container-id}` with documented status/error fields. Only once ready call `POST /{threads-user-id}/threads_publish` with creation_id. Verify returned thread ID/permalink through read. If a text auto-publish option exists, don't enable it in MVP: use explicit create/publish and track mutation. Check current char limit, media limits, publishing quotas; validation must be adapter-specific, no blind trim. Threads tone natural, 0–1 hashtag/topic (topic feature only confirmed support).

Carousel: child media_type IMAGE/VIDEO, `is_carousel_item=true`, URL; persist IDs/ordered list, poll each if required. Parent media_type=CAROUSEL, children + text, publish parent after ready. Confirm item limits and mixed media. No secrets in signed URL log. Use same approved variant across other platforms if compatible; R2 only removed after every remote ref done. Handle unavailable media/expired URLs as state machine, no blind duplicate POST. Analytics optional after rights and quota. References official Threads Postman and changelog.
