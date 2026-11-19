# Instagram adapter — Facebook Login path

Instagram Professional + linked Page per selected authentication path. Graph host/version pinned, correct `ig-user-id` obtained via authorized Page metadata. Use official content publishing. URL accessible via signed GET, no login/cookie. Confirm JPEG/image and video specs, max items and publication quota on current version.

## Image
`POST /{ig-user-id}/media` with `image_url`, `caption`; persist container. Query container status as documented until ready, then `POST /{ig-user-id}/media_publish` with `creation_id`. Verify returned IG media ID via read fields including permalink. If publish response missing, reconcile container and list where authorized; no blind repeat.

## Reel
```http
POST /{ig-user-id}/media
media_type=REELS
video_url=<signed URL>
caption=<approved caption>
share_to_feed=true
```
Store container ID; poll `GET /{container-id}?fields=status_code,status` using verified supported fields; FINISHED ready, IN_PROGRESS poll, ERROR/EXPIRED terminal or safe review. Published state indicates no duplicate. Then media_publish. Check status quota including container lifetime and publish limit. Do not create long before scheduled slot; provider expiration independent of R2 URL. Video target H.264 MP4 AAC vertical; official example constraints require current verification (not assumed universal).

## Carousel
Create each child `is_carousel_item=true` with image_url or documented video media_type/parameters. Poll each child ready; persist order and IDs. Create parent `media_type=CAROUSEL`, `children` list, caption. Poll then publish parent only. Do not reuse child container across incompatible jobs; verify current item count, aspect and mixed media rules. No automatic cropping without check. If partial child error, keep valid IDs within lifetime and retry only safely; parent not published until valid. In MVP reject mixed/unsupported shapes until tested.

Read-only status calls bounded; avoid generating multiple containers for same planned publish. Signed URL expiry before fetch needs safe reconcile then renewed link/new container only if no existing publish possible. Resumable binary optional later, no paid service added. Official Postman IG collection and developer docs references.md.
