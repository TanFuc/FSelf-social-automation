# State machines and invariants

## Batch
OPEN → SEAL_REQUESTED → SEALED → GENERATING → DRAFTS_READY. OPEN/SEAL_REQUESTED → NEEDS_INPUT if gaps; resolve back to SEAL_REQUESTED. CANCELLED terminal. After seal immutable asset list; late item goes to new OPEN or explicit owner amendment (new revision). Seal condition: no pending downloads/album debounce, all selected media READY or explicitly excluded, rights reviewed.

## Asset
RECEIVED → DOWNLOADING → VALIDATING → READY; invalid → REJECTED; transient → RETRY_WAIT; missing keyword/rights → NEEDS_REVIEW (can return READY). Physical content and semantic asset separate: same hash may belong to two dates/product labels; dedup bytes not facts. Cloud staging state separate: NONE → RESERVED → UPLOADING → AVAILABLE → DELETE_PENDING → DELETED. Ambiguous upload/cleanup → RECONCILE. No delete local while active ref.

## Draft / approval
DRAFT → NEEDS_REVIEW → APPROVED → SUPERSEDED (new revision) or REJECTED; approved immutable, approval references account, content hash, ordered media list + scheduled scope. Approval may expire by stock deadline. Editing generates new revision; old pending jobs cancelled transactionally. Stock refresh changes facts and requires review. Duplicate exact approved content blocked per account unless explicit override.

## Job
QUEUED → CLAIMED → PREFLIGHT → STAGING → REMOTE_CREATING → REMOTE_PROCESSING → PUBLISH_REQUESTED → VERIFYING → PUBLISHED. Steps skipped as valid (text-only no R2). Any pre-send transient → RETRY_WAIT; quota → BLOCKED_QUOTA; auth → BLOCKED_AUTH; media/stock → NEEDS_REVIEW or EXPIRED; cancellation → CANCELLED pre-send. After external mutation uncertainty → UNKNOWN_OUTCOME → RECONCILING; read-only reconciliation may restore known state or require owner. Non-retryable failure → FAILED_TERMINAL. Manual: QUEUED → MANUAL_READY → MANUAL_CONFIRMED or EXPIRED. Simulation: DRY_RUN_COMPLETE, never PUBLISHED.

## Invariants
- One publish job per `(account_id, content_revision_id)`; retry retains job ID; account-specific duplicate guard for equivalent caption+ordered media.
- Lease fencing prevents stale workers committing state; external side effect cannot be atomically fenced, hence durable intent + unknown handling; no exactly-once claim across provider boundaries.
- Page video ID, IG/Threads container ID stored as soon as obtained. Create/publish distinct attempts. A 200 response not necessarily published; verify provider read.
- Active reference includes UNKNOWN_OUTCOME and retryable; cleanup must not delete media required by another job. Hard 3-day lifecycle can delete despite active ref; reconcile/re-stage from local if allowed, never blindly republish.
- Terminal statuses immutable except explicit correction event with audit. All updates CAS on version and lease token. Every transition emits audit event.
