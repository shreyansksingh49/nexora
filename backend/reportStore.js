import "dotenv/config";
import { createHmac, randomUUID } from "node:crypto";
import db from "./db.js";

const secret = process.env.REPORT_FINGERPRINT_SECRET;

if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
  throw new Error("Invalid reporting secret.");
}

const allowedCategories = new Set([
  "suspicious_request",
  "payment_fraud",
  "impersonation",
  "other",
]);

export function fingerprintUpiId(value) {
  if (typeof value !== "string") {
    throw new Error("UPI ID is required.");
  }

  const normalized = value.trim().toLowerCase();

  if (
    normalized.length > 256 ||
    !/^[a-z0-9][a-z0-9._-]*@[a-z0-9][a-z0-9.-]*$/.test(
      normalized
    )
  ) {
    throw new Error("Unsupported UPI ID format.");
  }

  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update(`upi:v1:${normalized}`)
    .digest("hex");
}

export function submitReport({
  upiId,
  reporterId,
  category,
}) {
  if (
    typeof reporterId !== "string" ||
    !reporterId.trim()
  ) {
    throw new Error("Authenticated reporter required.");
  }

  if (!allowedCategories.has(category)) {
    throw new Error("Invalid report category.");
  }

  const fingerprint = fingerprintUpiId(upiId);
  const reportId = randomUUID();

  const statement = db.prepare(`
    INSERT INTO fraud_reports (
      id,
      subject_type,
      subject_fingerprint,
      reporter_id,
      category,
      status
    )
    VALUES (?, 'UPI', ?, ?, ?, 'pending')
    ON CONFLICT(subject_fingerprint, reporter_id)
    DO NOTHING
  `);

  const result = statement.run(
    reportId,
    fingerprint,
    reporterId,
    category
  );

  if (Number(result.changes) === 0) {
    return {
      success: false,
      message: "You have already reported this UPI ID.",
    };
  }

  return {
    success: true,
    reportId,
    status: "pending",
    message: "Report submitted for review.",
  };
}

export function lookupReputation(upiId) {
  const fingerprint = fingerprintUpiId(upiId);

  const result = db.prepare(`
    SELECT COUNT(*) AS count
    FROM fraud_reports
    WHERE subject_fingerprint = ?
      AND status = 'reviewed'
  `).get(fingerprint);

  const count = Number(result.count);

  return {
    status:
      count > 0
        ? "REVIEWED_REPORTS_FOUND"
        : "NO_REVIEWED_REPORTS",

    reviewedReportCount: count,

    message:
      count > 0
        ? "Reviewed community reports exist. This is not official confirmation of fraud."
        : "No reviewed reports found. This does not establish safety.",
  };
}