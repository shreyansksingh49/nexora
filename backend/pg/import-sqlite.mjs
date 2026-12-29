// Optional offline migration. Do not copy local demo accounts to a public deployment.
import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import db from "./db.js";
import { unseal } from "./moderation/evidence.js";
const args = process.argv.slice(2);
if (!args[0] || args.length > 2 || (args[1] && args[1] !== "--apply"))
  throw Error("Expected a frozen database path and optional --apply");
const source = new DatabaseSync(resolve(args[0]), { readOnly: true });
const tables = [
  "auth_users",
  "fraud_reports",
  "nx_admins",
  "nx_reviews",
  "nx_evidence",
  "nx_activity",
  "nx_votes",
  "recovery_mail",
  "family_links",
  "family_events",
  "family_mail",
];
const transient = [
  "auth_sessions",
  "family_push",
  "family_codes",
  "recovery_codes",
];
const dry = new Error("Dry run");
try {
  source.exec("BEGIN");
  assert.equal(
    source.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  assert(
    !source.prepare("PRAGMA foreign_key_check").get(),
    "Invalid SQLite references",
  );
  const all = [...tables, ...transient, "nx_totals"];
  for (const { name } of source
    .prepare(
      "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'",
    )
    .all())
    assert(all.includes(name), "Unknown source table. Inspect before import.");
  const totals = source
    .prepare("SELECT * FROM nx_totals WHERE singleton=1")
    .get();
  assert(totals);
  await db.atomic(async () => {
    await db.query(
      "LOCK TABLE " + all.join(",") + " IN ACCESS EXCLUSIVE MODE NOWAIT",
    );
    for (const table of [...tables, ...transient])
      assert(
        !(await db.query("SELECT 1 FROM " + table + " LIMIT 1")).rowCount,
        "Target must be empty",
      );
    const target = (await db.query("SELECT * FROM nx_totals")).rows;
    assert(
      target.length === 1 &&
        ["message", "voice", "url", "high"].every((k) => target[0][k] === 0),
      "Target counters must be empty",
    );
    for (const table of tables) {
      const cols = (
        await db.query(
          "SELECT column_name FROM information_schema.columns WHERE table_schema='nexora' AND table_name=$1 AND is_identity='NO' ORDER BY ordinal_position",
          [table],
        )
      ).rows.map((r) => r.column_name);
      assert(cols.length && cols.every((c) => /^[a-z_]+$/.test(c)));
      const srcCols = source
        .prepare("PRAGMA table_info(" + table + ")")
        .all()
        .map((c) => c.name);
      assert.deepEqual(
        [...cols].sort(),
        srcCols.sort(),
        "Different columns for " + table,
      );
      const sql =
        "INSERT INTO " +
        table +
        " (" +
        cols.join(",") +
        ") VALUES (" +
        cols.map((_, i) => "$" + (i + 1)).join(",") +
        ")";
      let n = 0;
      for (const row of source
        .prepare("SELECT * FROM " + table + " ORDER BY rowid")
        .iterate()) {
        if (table === "nx_evidence")
          unseal(row.report_id, Buffer.from(row.sealed));
        await db.query(
          sql,
          cols.map((c) =>
            row[c] instanceof Uint8Array ? Buffer.from(row[c]) : row[c],
          ),
        );
        n++;
      }
      assert.equal(
        (await db.query("SELECT count(*) n FROM " + table)).rows[0].n,
        n,
      );
      console.log(table, n);
    }
    await db.query(
      "UPDATE nx_totals SET since=$1,message=$2,voice=$3,url=$4,high=$5 WHERE singleton=1",
      [totals.since, totals.message, totals.voice, totals.url, totals.high],
    );
    if (!args.includes("--apply")) throw dry;
  });
  console.log("Import committed. Sign in and register push again.");
} catch (e) {
  if (e !== dry) {
    console.error(
      "Import failed. Verify target before retrying.",
      e.code || e.name,
    );
    process.exitCode = 1;
  } else console.log("Dry run successful. Rolled back.");
} finally {
  source.close();
  await db.close();
}
