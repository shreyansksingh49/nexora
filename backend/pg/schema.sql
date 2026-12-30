BEGIN;
SELECT pg_advisory_xact_lock(530912);
CREATE SCHEMA IF NOT EXISTS nexora;
REVOKE ALL ON SCHEMA nexora FROM PUBLIC;
SET LOCAL search_path = nexora, pg_catalog;

  CREATE TABLE IF NOT EXISTS auth_users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS auth_sessions (
 nx_order BIGINT GENERATED ALWAYS AS IDENTITY,
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at BIGINT NOT NULL,

    FOREIGN KEY(user_id)
      REFERENCES auth_users(id)
      ON DELETE CASCADE
  );





  CREATE TABLE IF NOT EXISTS fraud_reports (
 nx_order BIGINT GENERATED ALWAYS AS IDENTITY,
    id TEXT PRIMARY KEY,

    subject_type TEXT NOT NULL
      CHECK(subject_type IN ('UPI')),

    subject_fingerprint TEXT NOT NULL,

    reporter_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,

    category TEXT NOT NULL
      CHECK(category IN (
        'suspicious_request',
        'payment_fraud',
        'impersonation',
        'other'
      )),

    status TEXT NOT NULL DEFAULT 'pending'
      CHECK(status IN (
        'pending',
        'reviewed',
        'rejected'
      )),

    created_at TIMESTAMPTZ NOT NULL
      DEFAULT CURRENT_TIMESTAMP,

    reviewed_at TIMESTAMPTZ,

    UNIQUE(subject_fingerprint, reporter_id)
  );

  CREATE INDEX IF NOT EXISTS idx_report_lookup
  ON fraud_reports(subject_fingerprint, status);



 CREATE TABLE IF NOT EXISTS nx_admins(
   user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
   granted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
 );
 CREATE TABLE IF NOT EXISTS nx_reviews(
   report_id TEXT PRIMARY KEY REFERENCES fraud_reports(id),
   moderator TEXT NOT NULL,
   moderator_id TEXT NOT NULL,
   outcome TEXT NOT NULL CHECK(outcome IN ('reviewed','rejected')),
   reason TEXT NOT NULL,
   decided_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
 );
 CREATE INDEX IF NOT EXISTS nx_queue ON fraud_reports(status,created_at,id);

CREATE TABLE IF NOT EXISTS nx_evidence(
 report_id TEXT PRIMARY KEY REFERENCES fraud_reports(id) ON DELETE CASCADE,
 sealed BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS nx_reporter ON fraud_reports(reporter_id,created_at);

 CREATE TABLE IF NOT EXISTS nx_totals (
 singleton BIGINT PRIMARY KEY CHECK(singleton=1), since DATE DEFAULT CURRENT_DATE,
 message BIGINT DEFAULT 0, voice BIGINT DEFAULT 0, url BIGINT DEFAULT 0, high BIGINT DEFAULT 0);
 INSERT INTO nx_totals(singleton) VALUES(1) ON CONFLICT DO NOTHING;
 CREATE TABLE IF NOT EXISTS nx_activity (
 uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE, day DATE NOT NULL);
 CREATE TABLE IF NOT EXISTS nx_votes (
 uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 answer TEXT NOT NULL CHECK(answer IN ('yes','no')));


    CREATE TABLE IF NOT EXISTS recovery_mail(
      uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,email TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS recovery_codes(
      uid TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),email TEXT NOT NULL,
      digest TEXT NOT NULL,issued BIGINT NOT NULL,expires BIGINT NOT NULL,attempts BIGINT NOT NULL,
      PRIMARY KEY(uid,purpose));
    CREATE INDEX IF NOT EXISTS recovery_expiry ON recovery_codes(expires);


 CREATE TABLE IF NOT EXISTS family_links(
 id TEXT PRIMARY KEY, sender TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE, recipient TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
 created BIGINT NOT NULL, accepted BIGINT DEFAULT 0, enabled BIGINT DEFAULT 0,
 UNIQUE(sender,recipient), CHECK(sender<>recipient));
 CREATE TABLE IF NOT EXISTS family_events(
 id TEXT PRIMARY KEY, link TEXT NOT NULL REFERENCES family_links(id) ON DELETE CASCADE,
 stamp BIGINT NOT NULL, delivery TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS family_by_link ON family_events(link,stamp);
 CREATE TABLE IF NOT EXISTS family_mail(uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,email TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS family_codes(uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,email TEXT,hash TEXT,expires BIGINT);

CREATE TABLE IF NOT EXISTS family_push(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,endpoint TEXT UNIQUE NOT NULL,keys TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS nx_sessions_user ON auth_sessions(user_id,nx_order);
CREATE INDEX IF NOT EXISTS nx_sessions_expiry ON auth_sessions(expires_at);
CREATE INDEX IF NOT EXISTS nx_family_recipient ON family_links(recipient);
REVOKE ALL ON ALL TABLES IN SCHEMA nexora FROM PUBLIC;
DO $$ DECLARE r text; BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
 EXECUTE format('REVOKE ALL ON SCHEMA nexora FROM %I',r);
 EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA nexora FROM %I',r);
 END IF;
 END LOOP;
END $$;
COMMIT;
