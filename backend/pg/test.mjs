// Restricted to a disposable local PostgreSQL server. Never reads DATABASE_URL.
import pg from "pg";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
const port = Number(process.env.NX_TEST_PORT || 56432);
const password = process.env.NX_TEST_PASSWORD || "";
const admin = new pg.Client({
  host: "127.0.0.1",
  user: "postgres",
  database: "postgres",
  port,
  password,
  ssl: false,
});
await admin.connect();
let failed = 0;
try {
  for (const suite of [
    "analyticsCheck",
    "accountCheck",
    "privacyCheck",
    "moderation/check",
    "familyCheck",
  ]) {
    const db = "nxqa_" + randomBytes(8).toString("hex");
    await admin.query("CREATE DATABASE " + db);
    try {
      const env = {
        NODE_ENV: "test",
        NEXORA_HOST: "127.0.0.1",
        PORT: "0",
        PATH: process.env.PATH,
        REPORT_FINGERPRINT_SECRET: randomBytes(32).toString("hex"),
        DATABASE_URL:
          "postgres://postgres:" +
          encodeURIComponent(password) +
          "@127.0.0.1:" +
          port +
          "/" +
          db,
      };
      for (const k of ["SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE"])
        if (process.env[k]) env[k] = process.env[k];
      for (const script of ["init", suite])
        execFileSync(process.execPath, [script + ".mjs"], {
          cwd: import.meta.dirname,
          env,
          stdio: "inherit",
          timeout: 240000,
        });
      console.log("PASS", suite);
    } catch {
      failed++;
      console.log("FAIL", suite);
    } finally {
      await admin.query("DROP DATABASE " + db + " WITH (FORCE)");
    }
  }
} finally {
  await admin.end();
}
if (failed) process.exitCode = 1;
