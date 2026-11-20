CREATE TABLE social.social_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES social.brands(id),
  platform text NOT NULL CHECK(platform IN ('threads','facebook_page','instagram','facebook_personal')),
  external_id text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'mock' CHECK(mode='mock'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(platform,external_id),
  UNIQUE(id,brand_id)
);
CREATE TABLE social.content_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL UNIQUE REFERENCES social.batches(id),
  state text NOT NULL CHECK(state IN ('PLANNED','DRAFTS_READY')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE social.drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES social.content_plans(id),
  group_id uuid NOT NULL REFERENCES social.input_groups(id),
  account_id uuid NOT NULL REFERENCES social.social_accounts(id),
  revision integer NOT NULL DEFAULT 1,
  caption text NOT NULL,
  content_hash text NOT NULL,
  ordered_asset_ids uuid[] NOT NULL,
  state text NOT NULL CHECK(state IN ('DRAFT','APPROVED','REJECTED','SUPERSEDED')),
  valid_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(group_id,account_id,revision)
);
CREATE TABLE social.approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL UNIQUE REFERENCES social.drafts(id),
  actor_user_id bigint NOT NULL,
  approved_hash text NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE social.jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL UNIQUE REFERENCES social.drafts(id),
  account_id uuid NOT NULL REFERENCES social.social_accounts(id),
  state text NOT NULL CHECK(state IN ('QUEUED','DRY_RUN_COMPLETE')),
  run_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
