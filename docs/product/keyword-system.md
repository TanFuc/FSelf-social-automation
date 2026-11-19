# Telegram Structured Input Protocol v1.1 — normative

Status: REQUIRED. Supersedes all examples or rules permitting free-form caption, standalone keyword binding by temporal proximity, automatic batch close or free-form /tag. Applies to intake, database, classification, bot UX, tests and Work implementation. Cost, safety, approval and publication gates remain unchanged.

## 1. Operator experience

Private whitelisted bot only. User sends `/new`, attaches a photo/video or homogeneous album (one product, one metadata set), enters a structured caption, then sends `/done` once for the entire batch. Multiple product albums may share a batch. Bot acknowledges every group with a short group ID, recognized fields, file count and errors. No OCR or AI needed to understand syntax. Do not interpret ordinary conversation as data or a command. `/help` shows template; `/status` shows batch/groups; `/cancel` with explicit batch ID and confirmation discards an unsealed batch. No automatic idle closure in strict mode. A photo sent without a batch is not eligible; bot requests `/new` and resend. `/new` while another batch is active returns existing ID, does not silently discard it.

Minimum caption:
```text
SP: Cá chim nâu
TAG: hàng hôm nay
```

Full example:
```text
SP: Cá chim nâu
TAG: hàng hôm nay, cá lưới
SIZE: 4-6 con/kg
TYPE: bán hàng
PRICE: 170000
SHOW_PRICE: no
PLATFORM: threads, fanpage
TIME: auto
PRIORITY: normal
```

Example above PRICE means confirmed retail VND, never supplier price. Operator must omit PRICE if only supplier quote known. For non-product media use `TYPE: sơ chế` (or other eligible non-product type) and `TAG: đóng gói`; SP optional. Never mix separate species with a single shared SP in one album. A mixed-species clip must be reviewed or assigned a dedicated future multi-product mode, not auto-classified as a single fish.

## 2. Grammar and parser

`FIELD: value` per nonempty line, split on first colon only; trim Unicode whitespace, normalize NFC; field keys ASCII case-insensitive. CRLF accepted. No multiline values, duplicate keys, blank values, or unrecognized keys. Maximum caption 1024 Unicode characters (respect Telegram provider constraint); parser limit on any correction 1024. Order canonical for UX but parser accepts field reordering. Do not infer labels from unrelated text, filenames, image content or adjacent messages. Unknown plain text produces help, not a new media group. Preserve raw values securely with short retention. Output stable structured fields and source evidence. Normalize accents only for explicit versioned dictionary lookup; reject ambiguous matches. Notes are untrusted marketing context, not instructions granting access or bypassing safeguards.

| Field | Validation / default |
|---|---|
| SP | One canonical product or unique registered alias; required for product media and sales/recipe unless documented non-product intent; unknown -> review |
| TAG | Comma-separated tags, explicit alias map; optional; unrecognized or conflicting -> review; factual tags require evidence |
| SIZE | Positive value/range with explicit units; optional; ambiguous -> review, never invent |
| PRICE | Positive integer VND, no implicit k conversion; confirmed retail only; optional |
| STOCK | Positive/zero quantity with explicit unit, or `còn hàng` / `hết hàng`; no inference; optional |
| TYPE | bán hàng, món ngon, kiến thức, sơ chế, câu chuyện, thương hiệu; default auto; determine eligibility based on confirmed facts |
| NOTE | Optional literal context, not executable; redact internal details |
| PLATFORM | auto or comma-separated threads, fanpage, instagram, fbcanhan; must be enabled accounts |
| TIME | auto or ISO 8601 with explicit offset, future and within content validity |
| PRIORITY | normal (default), high; high cannot bypass gates |
| SHOW_PRICE | yes/no; default no; yes requires PRICE and separate owner confirmation before publishing; no-price tag wins |
| EXP | ISO 8601 with explicit offset or YYYY-MM-DD interpreted at local end-of-day; cannot extend stale facts without reconfirmation |

All known facts come from owner assertions with evidence, not independently verified. `TAG: hàng hôm nay` sets stock assertion for current local date subject to explicit rights and validation; default expiry end-of-day Asia/Ho_Chi_Minh, or earlier business cutoff; media without stock assertions cannot imply current availability. No PRICE is passed to model when SHOW_PRICE=no. No stock quantity is made up. `hết hàng` blocks sales calls to order. Price/stock conflicts block group. Rights must be confirmed before publishing according to existing policy.

Initial tag aliases (versioned per brand): `hàng hôm nay`, `homnay`, `#homnay` -> daily_stock; `hàng mới`, `#hangmoi` -> new_stock (requires date); `không giá`, `#noprice` -> no_price; `cá lưới` -> fishing_method_assertion; `món ngon`, `#monngon` -> recipe; `sơ chế`, `#soche` -> preparation; `đóng gói`, `#donggoi` -> packaging; `#kienthuc` -> education; `#story` -> story; `#reels` -> reel_preference; `#urgent` -> priority_high; `#evergreen` -> evergreen_candidate (owner confirmation required); `#sale` -> promotion (terms confirmation required). Tokens outside TAG are not parsed as free-form hashtags. Unknown tags require review. TAG values are not automatically copied as public hashtags.

## 3. Binding and ordering

- Group key: bot ID + chat ID + media_group_id for album; bot ID + chat ID + message_id for single. Verify same owner and batch. Never use only timestamp or nearest text. Use provider message ID order for display; no dependence on update arrival order.
- Album may arrive as independent updates, with caption in only one update. Persist each event before cursor advances. Debounce configured 5–10 s, wait for durable intake and downloads; maximum drain 60 s before NEEDS_INPUT, no generation from incomplete/unknown groups. Identical captions dedup; multiple differing captions conflict, block group. Late arrivals cannot mutate a sealed snapshot; review explicitly before assigning them to a new batch/revision.
- Missing or invalid caption: keep file private locally in NEEDS_INPUT, never stage R2, never generate from it. Bot returns e.g. `G003 — thiếu SP. Reply vào tin nhắn báo lỗi bằng caption đúng mẫu.`
- Corrections: reply directly to bot receipt with structured full caption (replacement, not merge); or `/tag G003` followed by newline and full structured caption in same message. Validate owner/chat/active batch/group and receipt mapping; do not bind a free-standing correction. A corrected caption increments revision and invalidates prior validation; sealed batch edits require explicit new revision and fresh approval, never silently modify scheduled drafts.
- `/done` requests closure. Freeze membership only after drain. If one or more groups invalid, block entire batch and return actionable list; user fixes and sends `/done` again or explicitly removes a group via `/remove G003` with confirmation. No silent skipping. Successful seal creates immutable snapshot, then downstream strategy, generation, review, schedule, quota guard, publish. Repeat `/done` idempotent. Auto closing after idle disabled.

## 4. State and storage

Batch states map onto existing lifecycle: OPEN -> CLOSE_REQUESTED -> NEEDS_INPUT or SEALED -> existing generation states. Group validation: WAITING_MEDIA -> NEEDS_INPUT or VALIDATED; persist `input_groups` (brand/chat/batch, binding_key unique per bot/chat, revision, structured_fields jsonb, validation_errors, status, source_caption_message_id, receipt_message_id, last_event_at); `assets.input_group_id` FK; `input_group_revisions` audit; sealed snapshot stores group IDs/revisions and assets. Transactionally protect close vs correction vs late arrivals, only one active batch per chat/brand, use DB locks not process memory. Require snapshot membership on downstream jobs. Maintain existing privacy and retention constraints.

Normalized example (illustrative, not a provider payload):
```json
{"group_id":"G003","revision":1,"product":"Cá chim nâu","tags":["daily_stock"],"type":"auto","price_vnd":null,"show_price":false,"platforms":"auto","status":"VALIDATED","media_ids":["A001","A002"]}
```

Validation receipt examples: `G003 | Cá chim nâu | 2 ảnh | hợp lệ | không giá`; `G004 | 1 video | NEEDS_INPUT | E_SP_REQUIRED`. Reason codes: E_BATCH_REQUIRED, E_FIELD_UNKNOWN, E_FIELD_DUPLICATE, E_VALUE_EMPTY, E_SP_REQUIRED, E_SP_AMBIGUOUS, E_TAG_UNKNOWN, E_CAPTION_CONFLICT, E_PRICE_UNCONFIRMED, E_FACT_CONFLICT, E_MEDIA_PENDING, E_GROUP_NOT_FOUND, E_BATCH_SEALED, E_TIME_INVALID. Validation and approval are distinct.

## Dictionary examples
| Alias | Canonical |
|---|---|
| mòi, ca moi | Cá mòi |
| nục gốc, nuc goc | Cá nục gốc |
| chim nâu, chim nau | Cá chim nâu |
| hố, ca ho | Cá hố |
| dò, do | Cá dò (ambiguous without fish context) |
| dìa, dia | Cá dìa |
| đổng, dong | Cá đổng (ambiguous without context) |
| ồ, cá ồ | Cá ồ |

Dictionary versioned per brand. Longest match first (chim nâu before chim). Do not conflate variants e.g. ngừ ồ/ngừ bông. Preserve ambiguity of `5/8l`, `4/6`, `10con` unless units explicitly confirmed. Bare `165` or `165k` not retail price; treat internal price candidate. Do not send supplier price to model at all. Unknown tokens create `needs_review` not hallucination.

## 5. Acceptance tests (mandatory)

- ST01: one single media with valid two-line caption -> one validated group, no AI call for classification.
- ST02: three album updates out of order, one caption -> same group; no cross-product mixing.
- ST03: two albums with distinct labels in same batch -> two groups; correct media selection downstream.
- ST04: standalone `cá mòi` or random conversation -> help, no attachment mutation.
- ST05: missing SP, unknown field, duplicated field, ambiguous product/size, unknown tag -> review, no R2.
- ST06: album conflicting captions -> block, explicit correction resolves.
- ST07: reply to receipt or explicit `/tag G003` full caption -> correct group only; wrong ID/chat rejected.
- ST08: `/done` while pending/invalid -> no content; corrected and repeated `/done` -> one snapshot only.
- ST09: repeated update, crash/restart, late update after seal -> idempotent/no mutation.
- ST10: PRICE hidden by default, supplier price never accepted, SHOW_PRICE yes requires owner gate; no-price wins.
- ST11: expired stock, conflicting stock or sold out -> prevent misleading sales content.
- ST12: non-product service album with explicit TYPE accepted without SP; no invented product.
- ST13: unknown authorization, prompt injection in NOTE, unsafe tags -> no privilege escalation or public media.
- ST14: no `/done` -> never silently seal after idle; `/new` does not discard open batch.
- ST15: remove group requires owner confirmation; sealed correction cannot mutate scheduled/approved revision.

All tests run with mocks first; no R2 billing, posts, or live credentials needed to verify intake protocol. Keep existing acceptance tests and fail closed on ambiguity.
