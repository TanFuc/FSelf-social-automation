-- Phase S1 (ADR-016): Envelope-encrypted per-account social credentials.
-- Plaintext tokens must never be stored in PostgreSQL or returned by any API.

CREATE TABLE social.social_account_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES social.social_accounts(id) ON DELETE RESTRICT,
  cipher_text text NOT NULL CHECK (length(cipher_text) > 0),
  iv text NOT NULL CHECK (length(iv) > 0),
  auth_tag text NOT NULL CHECK (length(auth_tag) > 0),
  key_version integer NOT NULL DEFAULT 1 CHECK (key_version >= 1),
  token_expires_at timestamptz,
  scopes text[] NOT NULL DEFAULT '{}',
  last_verified_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX social_account_credentials_one_active
  ON social.social_account_credentials(account_id)
  WHERE revoked_at IS NULL;
