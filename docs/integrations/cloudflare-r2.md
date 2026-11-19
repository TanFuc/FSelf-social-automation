# Cloudflare R2 integration

## Setup (owner, approval required)
Confirm Standard free tier and residual pay-as-you-go risk. No payment plan change by agent; Cloudflare may require payment method. If strict no charge possibility, don't activate. Dedicated account/bucket or whole-account usage coverage. Create private `social-media-stage` bucket Standard, no r2.dev/public custom domain, no IA transition. Scoped object read/write API token for this bucket, read-only analytics token separate if available. Save Account ID and S3 credentials locally. S3-compatible endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, region auto. No AWS account/subscription. Do not leak URL/token.

## Implementation
AWS SDK JS v3 S3Client + getSignedUrl, adapter in service. `PutObject` with stream and ContentLength, ContentType image/jpeg or video/mp4, key `stage/<brand>/<sha256>/<profile>.<ext>`. Guard reserve before request. No automatic multipart default for small files. Store deterministic key/version; verify presence/size (checksum if supported; ETag not universally hash). GET signature generated only after needed, default 4h. Signature binds HTTP method: GET URL may not pass HEAD; smoke test actual GET Range and actual Meta fetch; separate HEAD with proper auth if required. Don't append params, transform/custom domain signed URLs. No permanent URL stored; use encrypted short-lived memory if needed, log key hash only. If Meta doesn't accept signed URL, disable adapter and use direct upload if supported or manual; no silent public bucket fallback.

```ts
// illustrative; guard and typed config required
const s3 = new S3Client({region:'auto',endpoint:cfg.endpoint,credentials:cfg.credentials});
await s3.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:createReadStream(path),ContentLength:size,ContentType:mime}));
const url = await getSignedUrl(s3,new GetObjectCommand({Bucket:bucket,Key:key}),{expiresIn:14400});
```

## Cleanup
Reference count via DB, not integer counter alone. After all job refs complete and 2h grace, `DeleteObject`; confirm/reconcile without excessive list. Pending/unknown jobs protected by app, but hard provider lifecycle can still expire after 3 days. Set lifecycle expiration stage/ prefix 3 days and abort incomplete multipart 1 day; no IA. Orphan reconciliation with bounded list and reserved request credits. Daily peak and monthly quota are not reset by deletion. Read `../technical/quota-guard.md` before implementing.

## Verification
Owner verifies dashboard/account quotas, billing alert (if available), private bucket, lifecycle config. Test one tiny synthetic JPEG/MP4 within guard and explicit approval; no real customer image. Test GET, range, expiration, unauthorized URL, Meta capability, cleanup and missing object. If no reliable quota telemetry/attribution, keep disabled. Pricing and API docs in references.md.
