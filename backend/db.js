import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(
  fileURLToPath(import.meta.url)
);

const dataDir = path.join(__dirname, "data", "private");

mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(
  path.join(dataDir, "scamshield.db")
);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS fraud_reports (
    id TEXT PRIMARY KEY,

    subject_type TEXT NOT NULL
      CHECK(subject_type IN ('UPI')),

    subject_fingerprint TEXT NOT NULL,

    reporter_id TEXT NOT NULL,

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

    created_at TEXT NOT NULL
      DEFAULT CURRENT_TIMESTAMP,

    reviewed_at TEXT,

    UNIQUE(subject_fingerprint, reporter_id)
  );

  CREATE INDEX IF NOT EXISTS idx_report_lookup
  ON fraud_reports(subject_fingerprint, status);
`);

console.log("ScamShield reporting database ready!");

export default db;