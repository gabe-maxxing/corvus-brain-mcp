-- Run once as migration owner on a dedicated PostgreSQL database.
BEGIN;
CREATE ROLE corvus_intake NOLOGIN;
CREATE ROLE corvus_triage NOLOGIN;
CREATE SCHEMA intake;
REVOKE ALL ON SCHEMA intake FROM PUBLIC;
GRANT USAGE ON SCHEMA intake TO corvus_intake, corvus_triage;

CREATE TABLE intake.dumps (
  id uuid PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'public-mcp' CHECK (source = 'public-mcp'),
  topic text NOT NULL CHECK (topic IN ('agents','crow-code','research','idea','critique','paper-feedback','other')),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  handle varchar(64), contact varchar(254)
);
CREATE INDEX ON intake.dumps(received_at);
CREATE TABLE intake.waitlist (
  id uuid PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'public-mcp' CHECK (source = 'public-mcp'),
  email varchar(254) NOT NULL, why varchar(500)
);
CREATE TABLE intake.outbox (
  id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('dump','waitlist')),
  received_at timestamptz NOT NULL DEFAULT now(), due timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0, lease uuid
);
CREATE INDEX ON intake.outbox(due);
CREATE TABLE intake.buckets (
  hour timestamptz NOT NULL, key text NOT NULL, used integer NOT NULL, PRIMARY KEY(hour,key)
);
CREATE VIEW intake.counter AS SELECT count(*) AS total FROM intake.dumps;
CREATE VIEW intake.triage_input AS SELECT id, received_at, topic, body FROM intake.dumps;
CREATE TABLE intake.daily_reports (
  day date PRIMARY KEY, report jsonb NOT NULL, notified_at timestamptz
);
GRANT INSERT (id,topic,body,handle,contact) ON intake.dumps TO corvus_intake;
GRANT INSERT (id,email,why) ON intake.waitlist TO corvus_intake;
GRANT SELECT ON intake.counter TO corvus_intake;
GRANT SELECT, INSERT, UPDATE, DELETE ON intake.outbox, intake.buckets TO corvus_intake;
GRANT SELECT ON intake.triage_input TO corvus_triage;
GRANT SELECT, INSERT, UPDATE ON intake.daily_reports TO corvus_triage;
COMMIT;
