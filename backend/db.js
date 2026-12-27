import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { databasePath, requireFile } from "./storage.js";

const file = databasePath();
if (process.env.NODE_ENV === "production" || process.env.NEXORA_DATA_DIR !== undefined) {
  requireFile(file);
  const check = new DatabaseSync(file,{readOnly:true});
  try {
    if (!check.prepare("SELECT 1 FROM sqlite_schema WHERE name='fraud_reports' AND type='table'").get())
      throw Error("Unexpected database. Check NEXORA_DATA_DIR.");
  } finally { check.close(); }
} else {
  mkdirSync(path.dirname(file), {recursive:true,mode:0o700});
}
const db = new DatabaseSync(file);
db.exec("PRAGMA busy_timeout = 1500");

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