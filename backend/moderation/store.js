import db from "../db.js";
db.exec(`
 PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS nx_admins(
   user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
   granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
 );
 CREATE TABLE IF NOT EXISTS nx_reviews(
   report_id TEXT PRIMARY KEY REFERENCES fraud_reports(id),
   moderator TEXT NOT NULL,
   moderator_id TEXT NOT NULL,
   outcome TEXT NOT NULL CHECK(outcome IN ('reviewed','rejected')),
   reason TEXT NOT NULL,
   decided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
 );
 CREATE INDEX IF NOT EXISTS nx_queue ON fraud_reports(status,created_at,id);
`);
export function atomic(fn){
 db.exec("BEGIN IMMEDIATE");
 try {const result=fn();db.exec("COMMIT");return result}
 catch(e){db.exec("ROLLBACK");throw e}
}
export const isAdmin=id=>!!db.prepare('SELECT 1 FROM nx_admins WHERE user_id=?').get(id);
