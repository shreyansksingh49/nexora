# NEXORA PostgreSQL staging

Use this overlay in the full repository at e13ca62. It adds a parallel PostgreSQL entry point under backend/pg while the existing backend/server.js, npm start and root Dockerfile continue using SQLite. Keep both sets of handlers in sync until cutover. No host or database is provisioned automatically.

## First run

From the repository root with Docker Desktop running and Node 24 or newer, run npm ci --prefix backend and node deploy-pg/verify.cjs. This uses the official postgres:16-alpine image and an ephemeral database on a loopback port. It ignores the application's DATABASE_URL. The five test suites use disposable databases, simulated AI and mock mail. A privacy rollback test deliberately logs one database error. This runner does not start the full frontend.

## Supabase

1. Create a fresh staging project. For the first run, keep real user data out. Paste backend/pg/schema.sql into the SQL Editor as project owner. Run the whole transaction. Alternatively set DATABASE_URL to the owner URI in an isolated shell and run node backend/pg/init.mjs. Never put the owner password in your repo or frontend.
2. Keep nexora private and outside the Data API exposed schemas. The schema revokes public, anon and authenticated access. Use a separate non-owner login with a strong password for Express. For example, provision a plain login called nexora_app privately as administrator, then grant just these permissions in the SQL Editor. Never grant this role to browser users.

~~~sql
GRANT USAGE ON SCHEMA nexora TO nexora_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA nexora TO nexora_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA nexora TO nexora_app;
REVOKE INSERT, UPDATE, DELETE ON nexora.nx_admins FROM nexora_app;
~~~

3. Use the **session pooler** host and port 5432 from Connect. Substitute the application role in the username while retaining the project suffix. Encode password characters. No URI query string. Session settings require session mode. Do not use transaction port 6543. TLS verification is mandatory off loopback. If the endpoint needs a custom CA, mount the official CA as a secret and point NEXORA_PG_CA_FILE at it.
4. Keep DATABASE_URL, REPORT_FINGERPRINT_SECRET and optional provider keys in server secrets. For a fresh installation generate the fingerprint secret once with 32 random bytes encoded as 64 hex characters. Keep an encrypted copy. Never rotate it casually. Existing UPI fingerprints and evidence rely on it. Do not paste secrets into chat.

## Local integration and Render

For a local check run node backend/pg/server.js with NODE_ENV=development, PORT=5051, NEXORA_HOST=127.0.0.1, database credentials, fingerprint secret and AI_SERVICE_URL pointing to a separately running local AI service. Use /ready to check both dependencies. Development mode must remain private.

Build using docker build -f deploy-pg/Dockerfile -t nexora:pg . from the complete repo. It requires the full frontend and original portable model. The alternate launcher uses the host PORT for nginx and internal ports 5001 and 8000. Render should use this Dockerfile with root context, an exact HTTPS NEXORA_ORIGINS value without trailing slash, NODE_ENV=production and /ready as health check. Provide secrets at runtime only. Use one instance initially.

**Release blocker.** The uploaded AI returns demo=true. Production correctly returns 503 from /ready and rejects those predictions. Keep the service private until the classifier has been independently validated and a non-demo AI release exists. The URL scanner also labels results as demo. Validate proxy IP handling before live traffic. The current direct rate limits see nginx as one caller, so unrelated users can share a quota. Do not trust arbitrary forwarded headers. Multi-step transactions use a common advisory lock to preserve ordering. Load-test the lock and the four-connection pool before onboarding users. Test actual mail, push, backup restoration, memory limits and the frontend separately.

## Optional historical import

A fresh database needs no import. The importer is for authorized migration of real records only. Never copy test accounts to production. It preserves admin grants, emails, encrypted evidence and account password hashes. It excludes sessions, browser subscriptions and temporary codes, so users must sign in again. Use the original fingerprint secret. Report encryption is checked during import, but a database without evidence cannot validate the secret this way.

Stop writes and make verified encrypted backups. Use a consistent, isolated SQLite snapshot restored outside the repo. Use a fresh, empty staging database with the schema already installed and a migration role with write and lock privileges. Keep the app stopped. From repository root run node backend/pg/import-sqlite.mjs PATH_TO_SNAPSHOT for rollback-only validation. Identity sequences may advance during a dry run. Review counts before explicitly adding --apply. The importer is for small databases and refuses nonempty targets. Check sign-in, evidence access, counts, timestamps and account removal in staging. Do not run SQLite retention or snapshot scripts against PostgreSQL. Use PostgreSQL backups with restore drills. node backend/pg/retention.mjs 90 is a dry run.

Keep SQLite intact until cutover is verified. If a rollback is needed after real traffic, reconcile new writes and deletions before reverting. Do not silently switch to an old copy.
