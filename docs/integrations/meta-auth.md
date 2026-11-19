# Meta authentication / account setup

Owner creates Meta Developer app(s) with applicable use cases, Page admin access, Instagram Professional account linked to Page for selected Facebook Login path; Threads profile and separate Threads authorization. App dashboard configuration, terms/privacy settings, app role/test users, redirect URI and access review requirements vary. Never assume dev mode allows publishing to all users. Verify app mode and permissions by actual authorized capability tests. No auto upgrade or purchase. Use manual owner OAuth consent; Work must not ask owner to share passwords, cookie or real token in chat. Store secrets locally only.

| Adapter | Candidate permissions (verify current use case) |
|---|---|
| Facebook Page | pages_show_list, pages_read_engagement, pages_manage_posts; dependent permissions/role as required |
| Instagram Facebook Login | instagram_basic, instagram_content_publish, pages_show_list, pages_read_engagement; required linked Page access |
| Threads | threads_basic, threads_content_publish; insights permission only P1 |

Select Facebook Login integration for IG in MVP; do not mix Instagram Login host/token/scope naming. Graph version and Threads version pinned from docs/real app; no `latest` or hardcoded outdated v16.0. Use Page token scoped to intended Page, IG compatible authorized token, separate Threads token. Use Authorization bearer where endpoint supports, otherwise documented OAuth auth; redact query params. Verify account identity before publish. Token expiration/refresh distinct per provider; persist expiry if known, check before scheduling, block on invalid/expired, notify owner. Do not promise perpetual tokens. Reauth owner action. Keep encrypted n8n credentials or service secret mount. No tokens in DB, logs, workflow exports, screenshots, prompt or source.

Checklist: identity, permissions, app role/mode, text/image/video capability, upload/read/verify, post quota, token lifecycle, revocation, no paid features, publish owner-approved test only. If provider restricts app, use manual fallback; do not evade review via cookie/browser automation. Source links in references.md.
