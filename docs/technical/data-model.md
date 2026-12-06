# PostgreSQL data model (logical + DDL baseline)

Use schema `social`, UUID PKs (`gen_random_uuid()` if supported), timestamptz UTC, bigint bytes/IDs (Telegram IDs safe as 64-bit/string in JS), jsonb only flexible metadata. FK with explicit restrict or cascade for dependent join rows. Never delete historical published posts via cascading asset delete. Store dates local as `date` derived using brand TZ. All mutable entities created_at, updated_at, version; no plaintext creds.

| Table | Core fields (in addition to PK/timestamps) | Constraints/indexes |
|---|---|---|
| saas_users | email/username, password_hash, role (`owner`/`operator`), enabled, last_login_at | unique email/username |
| saas_sessions | user_id, token_hash, expires_at, revoked_at | unique token_hash; index user_id |
| brands | slug, name, timezone, profile jsonb, keyword_dictionary jsonb, config jsonb, enabled, updated_at | unique slug; managed dynamically via SaaS UI |
| authorized_users | brand_id, tg_user_id, tg_chat_id, role, enabled | unique brand/user/chat |
| telegram_chat_bindings | bot_alias, chat_id, brand_id, is_default, updated_at | unique (bot_alias, chat_id, brand_id); partial unique default brand per (bot_alias, chat_id) |
| social_accounts | brand_id, platform (`facebook_page`/`instagram`/`threads`/`facebook_personal`), display_name, external_id, publish_mode (`dry_run`/`semi_auto`/`manual_pack`), daily_post_limit, slots_config jsonb, allowlisted, credential_ref, capability_snapshot, enabled | unique (platform, external_id); index (brand_id, platform); N accounts per brand/platform supported |
| social_account_credentials | account_id, cipher_text, iv, auth_tag, key_version, token_expires_at, scopes text[], last_verified_at, revoked_at | unique active account_id; AES-256-GCM encrypted at rest; never returned to client |
| prompt_templates | brand_id, scope (`brand_default`/`platform`/`account`), platform nullable, account_id nullable, name, active_version_id, enabled, updated_at | unique active scope per (brand_id, scope, platform, account_id); system safety/output-contract remains locked in backend |
| prompt_template_versions | template_id, version, system_instructions, user_prompt_template, variables_schema jsonb, created_by, change_note, created_at | unique (template_id, version); immutable history for rollback & audit |
| telegram_cursor | bot_alias, next_offset, lease_until, fence | PK alias |
| source_events | bot_alias, update_id, chat_id, message_id, album_id, payload_redacted, received_at | unique bot/update; index chat/album |
| batches | brand_id, chat_id, state, requested_close_at, stock_valid_until, snapshot_version | partial unique open batch per chat/brand |
| files | sha256, bytes, mime, local_relpath, status, deleted_at | unique sha256; nonnegative bytes |
| assets | brand_id,batch_id,file_id nullable,source_event_id,telegram_file_id,caption_redacted,labels jsonb,rights_status,review_reason,stock_valid_until,reusable | unique event/item; batch index |
| variants | asset/file reference, profile_key, pipeline_version, file_id, ffprobe jsonb | unique source file/profile/version |
| product_facts | asset_id, canonical_name, size_raw, price_internal nullable, confirmed_sale_price nullable, unit, fact_source, valid_until | price internal never exposed in generation DTO |
| content_plans | batch_id, brand_id, generation_hash, state | unique generation_hash (model/prompt/batch) |
| drafts | plan_id, account_id, logical_id, revision, caption, format, content_hash, facts_snapshot jsonb, valid_until, state | unique logical_id/revision |
| draft_media | draft_id, variant_id, ordinal | PK draft/ordinal, unique draft/variant |
| approvals | draft_id, actor_user_id, approved_hash, approved_scope, expires_at, revoked_at | unique active draft approval |
| callback_tokens | opaque_hash, chat_id, actor_id, draft_id, action, expires_at, used_at | unique token hash |
| jobs | draft_id,account_id,state,run_at,lease_until,lease_owner,fence,attempt_count,next_action_at,remote_ref,post_id,last_error_code | unique draft/account; index state/next_action_at |
| job_attempts | job_id, phase, attempt_no, intent_id, request_fingerprint, state, external_id, redacted_error | unique intent; index job |
| staged_objects | bucket,key,variant_id,bytes,state,etag,created_at,expires_hint,deleted_at | unique bucket/key, active variant dedup |
| staged_refs | staged_object_id,job_id,released_at | PK object/job; active index |
| quota_periods | provider,account_ref,billing_period,estimated_a,b,confirmed_a,b,storage_bytes,observed_at,state | unique provider/account/period |
| quota_reservations | period_id,operation_id,bytes,a_ops,b_ops,state,lease_until | unique operation_id; nonnegative |
| quota_daily_peaks | account_ref,UTC_day,peak_bytes,external_estimate | PK account/day |
| quota_events | reservation_id,delta,operation,state,occurred_at,source | append-only |
| publish_history | job_id,platform,post_id,permalink,verified_at,mode | unique job; unique platform/account/post ID (include account_id) |
| metrics | history_id,metric_name,value,sampled_at | unique history/metric/sample |
| audit_log | actor,action,entity_type,entity_id,correlation_id,redacted_details | index entity/time |
| settings | key,value,version,updated_by | unique key; kill switches |

## Representative SQL (not full migrations)
```sql
CREATE TABLE social.jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES social.drafts(id),
  account_id uuid NOT NULL REFERENCES social.social_accounts(id),
  state text NOT NULL,
  run_at timestamptz NOT NULL,
  next_action_at timestamptz NOT NULL,
  lease_until timestamptz,
  lease_owner text,
  fence bigint NOT NULL DEFAULT 0,
  attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count >= 0),
  remote_ref jsonb,
  post_id text,
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(draft_id, account_id)
);
CREATE INDEX jobs_due ON social.jobs(state,next_action_at);
```
Full migration must define states via CHECK/enum, cross-brand FK/transaction checks, approval constraint, active ref unique indexes. Do not use sample SQL standalone before dependent tables. Encrypt disk/backups as appropriate; redact raw event payload; store caption source with retention and no sensitive data in model prompt. File unlink updates status, never erases historical reference. Decimal currency integer VND; no floats for sizes/quotas. Use UTC dates for quota accounting, billing window verified from provider. SQL tests: concurrent claim, reserve, stale fence, unique update, album race, migration replay/restore.


## v1.1 — Strict Telegram input (mandatory)
Follow `docs/product/keyword-system.md` (relative to repository root) as the normative input contract: `/new` → one product/metadata set per album or single media, structured `KEY: VALUE` caption → validate each group → `/done`. No free-text proximity binding or idle auto-seal. Invalid groups block batch; explicit ID/reply corrections only. This overrides earlier loose caption examples; existing cost/approval/publish gates remain mandatory.
