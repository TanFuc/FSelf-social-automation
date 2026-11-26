# Blockers and remaining engineering work — updated 26/11/2026

| Area | Current impact | Next action | Owner input needed now? |
|---|---|---|---|
| Real Telegram bot | Poller/download/send code untested against a real bot; webhook preflight only unit-tested | Complete callback, then owner supplies bot credential locally and allowlist IDs for controlled test | Later, for live test |
| n8n existing deployment | New service network is isolated; existing workflows untouched | Back up n8n, plan private network attachment and credential; finish endpoints before activation | Later, before altering running n8n |
| Gemini Free | Standalone output validator exists; no selected model/project or privacy consent | Verify model/tier, then implement guarded adapter and connect validator | Later |
| R2 residual billing risk | R2 disabled; synthetic guard alone cannot control account usage | Implement telemetry, stage/ref/cleanup/reconcile and run risk review | Yes, only before any R2 activation |
| Meta/Threads APIs | No verified accounts, permissions, API version or adapters | Implement against current official capabilities with mocks first | Later, before live post |
| Media/video and operations | Synthetic 5-second video and isolated schema restore passed; malformed/large media and full recovery remain untested | Add adverse video tests, retention and media/secret restore drill | No |

Missing credentials do not block independent mock development. No paid service, real publish, existing container change, or destructive user-data action is authorized by this report.
