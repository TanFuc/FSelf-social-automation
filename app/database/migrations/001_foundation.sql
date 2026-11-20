CREATE SCHEMA IF NOT EXISTS social;
CREATE TABLE IF NOT EXISTS social.schema_migrations (
  version integer PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE social.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE social.telegram_cursor (
  bot_alias text PRIMARY KEY,
  next_offset bigint NOT NULL DEFAULT 0,
  lease_until timestamptz,
  fence bigint NOT NULL DEFAULT 0
);
CREATE TABLE social.source_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_alias text NOT NULL,
  update_id bigint NOT NULL,
  chat_id bigint NOT NULL,
  message_id bigint NOT NULL,
  album_id text,
  kind text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(bot_alias, update_id)
);
CREATE TABLE social.batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES social.brands(id),
  bot_alias text NOT NULL,
  chat_id bigint NOT NULL,
  owner_user_id bigint NOT NULL,
  state text NOT NULL CHECK(state IN ('OPEN','CLOSE_REQUESTED','NEEDS_INPUT','SEALED','CANCELLED')),
  requested_close_at timestamptz,
  snapshot jsonb,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX batches_one_active ON social.batches(brand_id, bot_alias, chat_id)
  WHERE state IN ('OPEN','CLOSE_REQUESTED','NEEDS_INPUT');
CREATE TABLE social.input_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES social.batches(id),
  bot_alias text NOT NULL,
  chat_id bigint NOT NULL,
  binding_key text NOT NULL,
  group_no integer NOT NULL CHECK(group_no > 0),
  revision integer NOT NULL DEFAULT 1,
  caption text,
  fields jsonb,
  validation_errors text[] NOT NULL DEFAULT '{}',
  status text NOT NULL CHECK(status IN ('WAITING_MEDIA','NEEDS_INPUT','VALIDATED')),
  source_caption_message_id bigint,
  receipt_message_id bigint,
  last_event_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(bot_alias, chat_id, binding_key),
  UNIQUE(batch_id, group_no),
  UNIQUE(bot_alias, chat_id, receipt_message_id)
);
CREATE TABLE social.input_group_revisions (
  group_id uuid NOT NULL REFERENCES social.input_groups(id),
  revision integer NOT NULL,
  fields jsonb,
  validation_errors text[] NOT NULL,
  source_message_id bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(group_id, revision)
);
CREATE TABLE social.assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES social.input_groups(id),
  event_id uuid NOT NULL UNIQUE REFERENCES social.source_events(id),
  message_id bigint NOT NULL,
  telegram_file_id text NOT NULL,
  media_kind text NOT NULL CHECK(media_kind IN ('photo','video')),
  bytes bigint NOT NULL CHECK(bytes >= 0),
  state text NOT NULL CHECK(state IN ('RECEIVED','READY','REJECTED')),
  rights_status text NOT NULL DEFAULT 'unknown' CHECK(rights_status IN ('unknown','approved','rejected')),
  local_relpath text,
  sha256 text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(group_id, message_id)
);
CREATE TABLE social.audit_log (
  id bigserial PRIMARY KEY,
  actor text NOT NULL,
  action text NOT NULL,
  entity_id uuid,
  reason_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX source_events_chat_album ON social.source_events(bot_alias, chat_id, album_id);
CREATE INDEX assets_group_state ON social.assets(group_id, state);
