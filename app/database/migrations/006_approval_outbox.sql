CREATE TABLE social.telegram_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL UNIQUE REFERENCES social.drafts(id),
  chat_id bigint NOT NULL,
  recipient_user_id bigint NOT NULL,
  body text NOT NULL CHECK(length(body)>0 AND length(body)<=3500),
  state text NOT NULL CHECK(state IN ('PENDING','SENDING','SENT','MOCK_SENT','UNKNOWN')),
  lease_until timestamptz,
  fence bigint NOT NULL DEFAULT 0,
  message_id bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX telegram_outbox_due ON social.telegram_outbox(state,created_at);
