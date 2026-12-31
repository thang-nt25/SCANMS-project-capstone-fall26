CREATE TABLE support_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES users(id),
 subject varchar(120) NOT NULL,
 status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','ACTIVE','DONE')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_owner_idx ON support_cases(owner_id,updated_at);
CREATE INDEX support_queue_idx ON support_cases(status,updated_at);
CREATE TABLE support_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 case_id uuid NOT NULL REFERENCES support_cases(id) ON DELETE CASCADE,
 sender_id uuid NOT NULL REFERENCES users(id),
 body text NOT NULL,
 status text,
 mime text,
 media bytea,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_thread_idx ON support_events(case_id,created_at);

ALTER TABLE support_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_events ENABLE ROW LEVEL SECURITY;
