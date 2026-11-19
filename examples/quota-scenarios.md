# Cost guard scenarios

Scenario A: 50 photos × 1 MB + 20 videos × 20 MB = 450 MB/day. If all media staged within one day and cleaned, daily cloud peak depends on overlap and unresolved jobs, not total month uploads. 30-day uploads ~13.5 GB; not necessarily 13.5 GB-month. Guard cap 5 GB, 1 GB/day; check actual bytes including retries and variants. No guaranteed $0.

Scenario B: Account observed 4.9 GB current, two workers request 80 MB each. Transaction on account quota row allows one reservation (4.98 GB), blocks second. No duplicate stage for identical asset. Release after confirmed absence/deletion, not on timeout. Daily attempted upload counter stays incremented.

Scenario C: R2 bucket empty but another app in account uses 8 GB. Guard must block because whole-account cap exceeded. If scope unknown, block even if own bucket empty. Account analytics lag means no perfect real-time cap; reserve safety margin, disable when uncertain.

Scenario D: signed GET leak generates unexpected reads; stop new staging, inspect provider account, delete safe leaked object/revoke credentials as needed, reconcile affected active jobs. External reads outside app may still incur charges before detection. Absolute no-billing-risk means R2 off.

Scenario E: AI free request 429. Preserve batch, notify user, wait reset or use template. Never create paid key or turn on billing. Text-only Threads or FB manual can work without R2; direct video fallback only after capability tested and owner approval.
