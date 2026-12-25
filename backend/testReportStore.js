import db from "./db.js";

import {
  submitReport,
  lookupReputation,
} from "./reportStore.js";

db.exec("BEGIN");

try {
  const report = submitReport({
    upiId: "scamshield-demo@invalid",
    reporterId: "synthetic-test-user",
    category: "suspicious_request",
  });

  console.log("First report:", report);

  const duplicate = submitReport({
    upiId: "scamshield-demo@invalid",
    reporterId: "synthetic-test-user",
    category: "suspicious_request",
  });

  console.log("Duplicate report:", duplicate);

  console.log(
    "Before review:",
    lookupReputation("scamshield-demo@invalid")
  );

  db.prepare(`
    UPDATE fraud_reports
    SET status = 'reviewed',
        reviewed_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(report.reportId);

  console.log(
    "After review:",
    lookupReputation("scamshield-demo@invalid")
  );
} finally {
  db.exec("ROLLBACK");
  console.log("Synthetic test records removed.");
}