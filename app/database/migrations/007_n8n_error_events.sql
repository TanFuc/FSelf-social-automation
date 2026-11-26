CREATE TABLE social.workflow_error_events (
  id bigserial PRIMARY KEY,
  workflow_id text NOT NULL,
  execution_id text NOT NULL,
  error_code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(workflow_id,execution_id)
);
