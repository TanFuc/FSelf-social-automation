CREATE TABLE social.quota_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK(provider='r2'),
  account_ref text NOT NULL,
  billing_period text NOT NULL,
  scope text NOT NULL CHECK(scope IN ('entire_account','unknown')),
  state text NOT NULL CHECK(state IN ('FRESH','STALE','MISMATCH','BLOCKED')),
  observed_at timestamptz NOT NULL,
  observed_storage_bytes bigint NOT NULL CHECK(observed_storage_bytes>=0),
  observed_a_ops bigint NOT NULL CHECK(observed_a_ops>=0),
  observed_b_ops bigint NOT NULL CHECK(observed_b_ops>=0),
  external_read_buffer bigint NOT NULL CHECK(external_read_buffer>=0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider,account_ref,billing_period)
);
CREATE TABLE social.quota_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES social.quota_periods(id),
  operation_id text NOT NULL UNIQUE,
  bytes bigint NOT NULL CHECK(bytes>=0),
  a_ops bigint NOT NULL CHECK(a_ops>=0),
  b_ops bigint NOT NULL CHECK(b_ops>=0),
  state text NOT NULL CHECK(state IN ('RESERVED','UNKNOWN','COMMITTED_UNRECONCILED','RECONCILED')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quota_reservations_period_state ON social.quota_reservations(period_id,state);
