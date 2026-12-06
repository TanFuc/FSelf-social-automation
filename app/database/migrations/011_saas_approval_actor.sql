-- Phase S2: Track SaaS web user actor on approvals alongside Telegram approvals
-- and allow job cancellation state for queued dry-run jobs.

ALTER TABLE social.approvals
  ADD COLUMN IF NOT EXISTS saas_user_id uuid REFERENCES social.saas_users(id) ON DELETE SET NULL;

ALTER TABLE social.jobs DROP CONSTRAINT IF EXISTS jobs_state_check;
ALTER TABLE social.jobs ADD CONSTRAINT jobs_state_check
  CHECK (state IN ('QUEUED', 'DRY_RUN_COMPLETE', 'CANCELLED'));
