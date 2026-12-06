-- Phase S1 (ADR-016): Configurable posting prompt templates with immutable version history.
-- System safety rules and output-contract remain locked in backend code.

CREATE TABLE social.prompt_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES social.brands(id) ON DELETE RESTRICT,
  scope text NOT NULL CHECK (scope IN ('brand_default', 'platform', 'account')),
  platform text CHECK (platform IN ('threads', 'facebook_page', 'instagram', 'facebook_personal')),
  account_id uuid,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  active_version_id uuid,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT prompt_templates_scope_fields CHECK (
    (scope = 'brand_default' AND platform IS NULL AND account_id IS NULL) OR
    (scope = 'platform' AND platform IS NOT NULL AND account_id IS NULL) OR
    (scope = 'account' AND account_id IS NOT NULL)
  ),
  CONSTRAINT prompt_templates_account_same_brand
    FOREIGN KEY (account_id, brand_id) REFERENCES social.social_accounts(id, brand_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX prompt_templates_unique_brand_default
  ON social.prompt_templates(brand_id)
  WHERE scope = 'brand_default';

CREATE UNIQUE INDEX prompt_templates_unique_platform
  ON social.prompt_templates(brand_id, platform)
  WHERE scope = 'platform';

CREATE UNIQUE INDEX prompt_templates_unique_account
  ON social.prompt_templates(brand_id, account_id)
  WHERE scope = 'account';

CREATE TABLE social.prompt_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES social.prompt_templates(id) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version >= 1),
  system_instructions text NOT NULL DEFAULT '',
  user_prompt_template text NOT NULL CHECK (length(trim(user_prompt_template)) > 0),
  allowed_variables text[] NOT NULL DEFAULT '{}',
  change_note text NOT NULL DEFAULT '',
  created_by uuid REFERENCES social.saas_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(template_id, version)
);

ALTER TABLE social.prompt_templates
  ADD CONSTRAINT prompt_templates_active_version_fk
  FOREIGN KEY (active_version_id) REFERENCES social.prompt_template_versions(id) ON DELETE RESTRICT;

CREATE INDEX prompt_template_versions_template_ver
  ON social.prompt_template_versions(template_id, version DESC);
