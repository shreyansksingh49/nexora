import { usage } from "../analytics.js";
import { details } from "./evidence.js";
import { fingerprintUpiId } from "../reportStore.js";
import { rateLimit } from "express-rate-limit";
import db from "../db.js";
import { atomic, isAdmin } from "./store.js";
const reasons = {
  reviewed: ["Independent evidence checked", "Matched a documented incident"],
  rejected: [
    "Insufficient evidence",
    "Incorrect category or target",
    "Spam or abuse",
  ],
};
const states = ["pending", "reviewed", "rejected"];
export function moderation(router, auth) {
  router.use(
    "/moderation",
    auth,
    async (req, res, next) => {
      if (!(await isAdmin(req.user.id)))
        return res.status(403).json({ error: "Moderator access required." });
      next();
    },
    rateLimit({
      windowMs: 60000,
      limit: 90,
      message: { error: "Please wait a minute." },
    }),
  );
  router.get("/moderation/:id/evidence", details);
  router.get("/moderation", async (req, res) => {
    const { state = "pending", page = "1" } = req.query;
    if (
      !states.includes(state) ||
      typeof page !== "string" ||
      !/^\d{1,7}$/.test(page) ||
      Number(page) < 1
    )
      return res.status(400).json({ error: "Invalid filter." });
    const counts = { pending: 0, reviewed: 0, rejected: 0 };
    for (const r of await db
      .prepare("SELECT status,count(*) AS n FROM fraud_reports GROUP BY status")
      .all())
      counts[r.status] = r.n;
    const pages = Math.max(1, Math.ceil(counts[state] / 10)),
      current = Math.min(Number(page), pages);
    const rows = await db
      .prepare(
        `SELECT f.id,substr(f.subject_fingerprint,1,12) AS ref,
     f.category,f.created_at AS created,f.reviewed_at AS decided,
     f.reporter_id=? AS own,a.moderator,a.reason,
     (SELECT count(*) FROM fraud_reports x WHERE x.subject_fingerprint=f.subject_fingerprint AND x.status='reviewed') AS reviewed
     FROM fraud_reports f LEFT JOIN nx_reviews a ON a.report_id=f.id
     WHERE f.status=? ORDER BY ${state === "pending" ? "f.created_at ASC" : "f.reviewed_at DESC"},f.id LIMIT 10 OFFSET ?`,
      )
      .all(req.user.id, state, (current - 1) * 10);
    res.json({
      usage: await usage(),
      counts,
      rows,
      pages,
      current,
      reasons,
      user: req.user.username,
    });
  });
  router.post("/moderation/:id", async (req, res) => {
    const { outcome, reason } = req.body ?? {};
    if (
      !["reviewed", "rejected"].includes(outcome) ||
      !reasons[outcome].includes(reason)
    )
      return res
        .status(400)
        .json({ error: "Choose a valid decision and reason." });
    const id = req.params.id;
    const error = await atomic(async () => {
      const r = await db
        .prepare(
          "SELECT reporter_id,status,subject_fingerprint FROM fraud_reports WHERE id=?",
        )
        .get(id);
      if (!r) return [404, "Report missing."];
      if (!(await isAdmin(req.user.id)) || r.reporter_id === req.user.id)
        return [403, "A different moderator must review this report."];
      if (r.status !== "pending")
        return [409, "Already decided. Refresh the queue."];
      if (outcome === "reviewed") {
        let ref;
        try {
          ref = fingerprintUpiId(req.body.upiId);
        } catch {
          return [400, "Enter a valid UPI ID from independent evidence."];
        }
        if (ref !== r.subject_fingerprint)
          return [400, "UPI ID does not match the report."];
      }
      await db
        .prepare(
          "UPDATE fraud_reports SET status=?, reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'",
        )
        .run(outcome, id);
      await db
        .prepare(
          "INSERT INTO nx_reviews(report_id,moderator,moderator_id,outcome,reason) VALUES (?,?,?,?,?)",
        )
        .run(id, req.user.username, req.user.id, outcome, reason);
    });
    if (error) return res.status(error[0]).json({ error: error[1] });
    res.json({ success: true, outcome });
  });
}
