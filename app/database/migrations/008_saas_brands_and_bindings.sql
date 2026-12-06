-- Phase S1 (ADR-016): Dynamic multi-brand profiles, N social accounts per platform,
-- Telegram chat-to-brand bindings, and SaaS authentication tables.

ALTER TABLE social.brands
  ADD COLUMN IF NOT EXISTS profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS keyword_dictionary jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE social.social_accounts
  ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS publish_mode text NOT NULL DEFAULT 'dry_run'
    CHECK (publish_mode IN ('dry_run', 'semi_auto', 'manual_pack')),
  ADD COLUMN IF NOT EXISTS daily_post_limit integer NOT NULL DEFAULT 1
    CHECK (daily_post_limit >= 0 AND daily_post_limit <= 50),
  ADD COLUMN IF NOT EXISTS slots_config jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS allowlisted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS capability_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE social.social_accounts
  ADD CONSTRAINT social_accounts_fb_personal_manual_only
  CHECK (platform <> 'facebook_personal' OR publish_mode IN ('dry_run', 'manual_pack'));

CREATE INDEX IF NOT EXISTS social_accounts_brand_platform
  ON social.social_accounts(brand_id, platform);

CREATE TABLE social.telegram_chat_bindings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_alias text NOT NULL,
  chat_id bigint NOT NULL,
  brand_id uuid NOT NULL REFERENCES social.brands(id) ON DELETE RESTRICT,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(bot_alias, chat_id, brand_id)
);

CREATE UNIQUE INDEX telegram_chat_bindings_one_default
  ON social.telegram_chat_bindings(bot_alias, chat_id)
  WHERE is_default = true;

CREATE INDEX telegram_chat_bindings_brand
  ON social.telegram_chat_bindings(brand_id);

CREATE TABLE social.saas_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE CHECK (length(trim(username)) >= 3),
  password_hash text NOT NULL CHECK (length(password_hash) >= 32),
  role text NOT NULL DEFAULT 'operator' CHECK (role IN ('owner', 'operator')),
  enabled boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE social.saas_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES social.saas_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  csrf_token_hash text NOT NULL CHECK (length(csrf_token_hash) = 64),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX saas_sessions_user_active
  ON social.saas_sessions(user_id, expires_at)
  WHERE revoked_at IS NULL;
