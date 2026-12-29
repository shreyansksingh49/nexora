import db from "./db.js";
import { atomic } from "./moderation/store.js";
const days = Number(process.argv[2] ?? 90),
  flag = process.argv[3];
if (
  !Number.isInteger(days) ||
  days < 1 ||
  days > 3650 ||
  (flag !== undefined && flag !== "--apply")
)
  throw Error("Usage: node retention.mjs DAYS [--apply]");
const criteria = `WHERE report_id IN (SELECT id FROM fraud_reports WHERE status IN ('reviewed','rejected')
 AND reviewed_at IS NOT NULL AND reviewed_at < CURRENT_TIMESTAMP + ?::interval)`;
const cutoff = "-" + days + " days";
try {
  await atomic(async () => {
    const { n } = await db
      .prepare("SELECT count(*) n FROM nx_evidence " + criteria)
      .get(cutoff);
    console.log(
      "Closed reports with evidence older than",
      days,
      "days since decision:",
      n,
    );
    if (flag === "--apply") {
      const { changes } = await db
        .prepare("DELETE FROM nx_evidence " + criteria)
        .run(cutoff);
      console.log("Removed evidence rows:", changes);
    } else console.log("Dry run. No evidence deleted.");
  });
} finally {
  await db.close();
}
