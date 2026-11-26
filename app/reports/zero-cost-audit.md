# Cost control audit — 20/11/2026

Bootstrap code accepts only `FREE_ONLY=true`, `ALLOW_PAID_SERVICES=false`, `R2_ENABLED=false`, `PUBLISH_MODE=dry_run`, and AI `mock`/`template`. No test invoked R2, Gemini or Meta. The quota reservation module is tested with synthetic account rows; it is not connected to Cloudflare and cannot authorize a real upload. An unknown scope or stale observation blocks a reservation. The application does not claim a hard provider spending cap or absolute zero cost, including local disk, CPU and internet.

Before any R2 activation: implement whole-account telemetry reconciliation, period/daily peak accounting, external fetch buffer, staged object refs, uncertain upload/delete handling and cleanup; verify a dedicated account or all-account usage; obtain owner acceptance of residual billing risk. Before Gemini activation: verify billing-disabled project, exact free model and privacy terms. These gates are NOT RUN.

Official [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/) lists Standard free allowance and pay-as-you-go charges beyond it. [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) distinguishes Free and Paid tiers and notes Free content-use terms. These provider pages do not replace account-specific verification.
