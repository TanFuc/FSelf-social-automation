ALTER TABLE social.input_groups DROP CONSTRAINT input_groups_status_check;
ALTER TABLE social.input_groups ADD CONSTRAINT input_groups_status_check
  CHECK(status IN ('WAITING_MEDIA','NEEDS_INPUT','VALIDATED','REMOVED'));
ALTER TABLE social.input_groups ADD COLUMN remove_requested_at timestamptz;
ALTER TABLE social.batches ADD COLUMN cancel_requested_at timestamptz;
