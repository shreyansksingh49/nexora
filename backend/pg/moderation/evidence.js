import db from "../db.js";
import { atomic } from "./store.js";
import { submitReport } from "../reportStore.js";
import {
  randomBytes,
  hkdfSync,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { deflateSync, inflateSync } from "node:zlib";

const key = hkdfSync(
  "sha256",
  Buffer.from(process.env.REPORT_FINGERPRINT_SECRET, "hex"),
  Buffer.alloc(32),
  "nexora-private-reports-v2",
  32,
);

function seal(id, details) {
  const nonce = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(id));
  const bytes = deflateSync(Buffer.from(JSON.stringify(details)), { level: 1 });
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
}
export function unseal(id, blob) {
  const decipher = createDecipheriv("aes-256-gcm", key, blob.subarray(0, 12));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(blob.subarray(12, 28));
  const data = Buffer.concat([
    decipher.update(blob.subarray(28)),
    decipher.final(),
  ]);
  return JSON.parse(
    inflateSync(data, { maxOutputLength: 4 * 1024 * 1024 }).toString(),
  );
}
function validate(body) {
  const { description, incident, amount = "", image = null } = body;
  if (
    typeof description !== "string" ||
    description.trim().length < 15 ||
    description.length > 1200
  )
    return "Describe the incident in 15–1200 characters.";
  if (
    /\b\d{9,}\b|[\w.-]+@[\w.-]+|\b(?:otp|pin|password|cvv)\D{0,10}\d{3,}/i.test(
      description,
    )
  )
    return "Remove private numbers, codes, addresses and UPI IDs from the description.";
  const date = new Date(incident + "T00:00:00Z");
  if (
    typeof incident !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(incident) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== incident ||
    date.getTime() > Date.now() + 19800000
  )
    return "Enter a valid incident date up to today (India).";
  if (
    typeof amount !== "string" ||
    (amount !== "" &&
      (!/^\d{1,9}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0))
  )
    return "Enter a positive amount with up to two decimal places or leave blank.";
  if (image !== null) {
    const { w, h, pixels } = image;
    if (
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      w < 1 ||
      h < 1 ||
      w > 1600 ||
      h > 1600 ||
      w * h > 800000 ||
      typeof pixels !== "string" ||
      pixels.length !== w * h * 4 ||
      /[^a-zA-Z0-9+/]/.test(pixels)
    )
      return "Invalid screenshot. Select a different image.";
  }
}
export async function fileReport(req, res) {
  const b = req.body || {},
    error = validate(b);
  if (error) return res.status(400).json({ error });
  const result = await atomic(async () => {
    const saved = await submitReport({
      upiId: b.upiId,
      category: b.category,
      reporterId: req.user.id,
    });
    if (saved.success) {
      const details = {
        description: b.description.trim(),
        incident: b.incident,
        amount: b.amount || "",
        image: b.image
          ? { w: b.image.w, h: b.image.h, pixels: b.image.pixels }
          : null,
      };
      await db
        .prepare("INSERT INTO nx_evidence VALUES(?,?)")
        .run(saved.reportId, seal(saved.reportId, details));
    }
    return saved;
  });
  res.status(result.success ? 201 : 409).json(result);
}
export async function mine(req, res) {
  const p = Number(req.query.page || 1);
  if (!Number.isSafeInteger(p) || p < 1 || p > 1000000)
    return res.status(400).json({ error: "Invalid page." });
  const rows = await db
    .prepare(
      `SELECT f.id,f.category,f.created_at,f.status,f.reviewed_at,a.reason
 FROM fraud_reports f LEFT JOIN nx_reviews a ON a.report_id=f.id
 WHERE f.reporter_id=? ORDER BY f.created_at DESC,f.nx_order DESC LIMIT 6 OFFSET ?`,
    )
    .all(req.user.id, (p - 1) * 5);
  res.json({ rows: rows.slice(0, 5), more: rows.length > 5 });
}
export async function details(req, res) {
  const row = await db
    .prepare(
      `SELECT f.reporter_id,e.sealed FROM fraud_reports f LEFT JOIN nx_evidence e ON e.report_id=f.id WHERE f.id=?`,
    )
    .get(req.params.id);
  if (!row || row.reporter_id === req.user.id)
    return res.status(404).json({ error: "Evidence unavailable." });
  res.json({ details: row.sealed ? unseal(req.params.id, row.sealed) : null });
}
