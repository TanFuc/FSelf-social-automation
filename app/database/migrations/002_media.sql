CREATE TABLE social.files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sha256 text NOT NULL UNIQUE CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  bytes bigint NOT NULL CHECK (bytes > 0),
  mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','video/mp4')),
  local_relpath text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE social.assets DROP CONSTRAINT assets_state_check;
ALTER TABLE social.assets ADD CONSTRAINT assets_state_check
  CHECK(state IN ('RECEIVED','DOWNLOADING','VALIDATING','PROCESSING','RETRY_WAIT','READY','REJECTED'));
ALTER TABLE social.assets ADD COLUMN file_id uuid REFERENCES social.files(id);
ALTER TABLE social.assets ADD COLUMN lease_until timestamptz;
ALTER TABLE social.assets ADD COLUMN fence bigint NOT NULL DEFAULT 0;
ALTER TABLE social.assets ADD COLUMN attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count >= 0);
ALTER TABLE social.assets ADD COLUMN error_code text;
ALTER TABLE social.assets ADD COLUMN next_action_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX assets_due ON social.assets(state,next_action_at);
