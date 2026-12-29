import { timingSafeEqual } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import db from "./db.js";
import { atomic } from "./moderation/store.js";
import { unseal } from "./moderation/evidence.js";

const sql = (text) => db.prepare(text);
async function summary(id) {
  const family =
    " FROM family_links l JOIN auth_users a ON a.id=CASE WHEN l.sender=? THEN l.recipient ELSE l.sender END ";
  const where = " WHERE l.sender=? OR l.recipient=?";
  return {
    lastScanDayUTC:
      (await sql("SELECT day FROM nx_activity WHERE uid=?").get(id))?.day ??
      null,
    helpfulVote:
      (await sql("SELECT answer FROM nx_votes WHERE uid=?").get(id))?.answer ??
      null,
    exportedAt: new Date().toISOString(),
    account: await sql(
      "SELECT username,created_at FROM auth_users WHERE id=?",
    ).get(id),
    sessionExpiryMs: (
      await sql(
        "SELECT expires_at FROM auth_sessions WHERE user_id=? AND expires_at>?",
      ).all(id, Date.now())
    ).map((s) => s.expires_at),
    recoveryEmail:
      (await sql("SELECT email FROM recovery_mail WHERE uid=?").get(id))
        ?.email ?? null,
    pendingRecoveryEmail:
      (
        await sql(
          "SELECT email FROM recovery_codes WHERE uid=? AND purpose='verify' AND expires>?",
        ).get(id, Date.now())
      )?.email ?? null,
    verifiedEmail:
      (await sql("SELECT email FROM family_mail WHERE uid=?").get(id))?.email ??
      null,
    pendingEmail:
      (
        await sql(
          "SELECT email FROM family_codes WHERE uid=? AND expires>?",
        ).get(id, Date.now())
      )?.email ?? null,
    pushDevices: (
      await sql("SELECT count(*) n FROM family_push WHERE uid=?").get(id)
    ).n,
    contacts: await sql(
      "SELECT a.username,l.sender=? AS outgoing,l.created,l.accepted,l.enabled" +
        family +
        where,
    ).all(id, id, id, id),
    alerts: await sql(
      "SELECT a.username,l.sender=? AS outgoing,e.stamp,e.delivery" +
        family +
        " JOIN family_events e ON e.link=l.id" +
        where,
    ).all(id, id, id, id),
    reports:
      await sql(`SELECT f.id,f.category,f.status,f.created_at,f.reviewed_at,r.reason,
      e.report_id IS NOT NULL AS "hasEvidence" FROM fraud_reports f
      LEFT JOIN nx_reviews r ON r.report_id=f.id LEFT JOIN nx_evidence e ON e.report_id=f.id
      WHERE f.reporter_id=? ORDER BY f.created_at DESC`).all(id),
    moderatorSince:
      (await sql("SELECT granted_at FROM nx_admins WHERE user_id=?").get(id))
        ?.granted_at ?? null,
    decisions: await sql(
      "SELECT outcome,reason,decided_at FROM nx_reviews WHERE moderator_id=?",
    ).all(id),
  };
}

async function erase(id) {
  await sql("DELETE FROM family_links WHERE sender=? OR recipient=?").run(
    id,
    id,
  );
  for (const table of ["family_codes", "family_mail", "family_push"])
    await sql("DELETE FROM " + table + " WHERE uid=?").run(id);
  await sql(
    "DELETE FROM nx_reviews WHERE report_id IN (SELECT id FROM fraud_reports WHERE reporter_id=?)",
  ).run(id);
  await sql("DELETE FROM fraud_reports WHERE reporter_id=?").run(id);
  await sql(
    "UPDATE nx_reviews SET moderator='[deleted]', moderator_id='' WHERE moderator_id=?",
  ).run(id);
  // Foreign keys remove sessions, roles, linked events and attached evidence.
  await sql("DELETE FROM auth_users WHERE id=?").run(id);
  return { success: true };
}

export function privacyRoutes(router, auth, hashPassword) {
  router.post(
    "/privacy",
    auth,
    rateLimit({
      windowMs: 900000,
      limit: 8,
      skipSuccessfulRequests: true,
      keyGenerator: (req) => req.user.id,
      message: { error: "Too many attempts. Try again in 15 minutes." },
    }),
    rateLimit({
      windowMs: 60000,
      limit: 20,
      message: { error: "Please wait a minute." },
    }),
    async (req, res) => {
      const id = req.user.id;
      const { action, password, confirmation, reportId } = req.body ?? {};
      if (
        !["export", "delete", "evidence"].includes(action) ||
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 128 ||
        (action === "delete" &&
          confirmation !== "DELETE " + req.user.username) ||
        (action === "evidence" &&
          (typeof reportId !== "string" || reportId.length > 128))
      )
        return res
          .status(400)
          .json({ error: "Check the password and confirmation fields." });
      const user = await sql(
        "SELECT salt,password_hash FROM auth_users WHERE id=?",
      ).get(id);
      const hash = await hashPassword(password, user.salt);
      if (!timingSafeEqual(hash, Buffer.from(user.password_hash, "hex")))
        return res.status(403).json({ error: "Incorrect password." });
      const data = await atomic(async () => {
        if (
          !(await sql(
            "SELECT 1 FROM auth_sessions WHERE user_id=? AND token_hash=? AND expires_at>?",
          ).get(id, req.sessionHash, Date.now()))
        )
          return null;
        if (action === "delete") return await erase(id);
        if (action === "export") return await summary(id);
        const record = await sql(
          "SELECT e.sealed FROM nx_evidence e JOIN fraud_reports f ON f.id=e.report_id WHERE f.reporter_id=? AND f.id=?",
        ).get(id, reportId);
        return record
          ? { reportId, details: unseal(reportId, record.sealed) }
          : { missing: true };
      });
      if (!data) return res.status(401).json({ error: "Sign in again." });
      if (data.missing)
        return res.status(404).json({ error: "Evidence unavailable." });
      res.json(data);
    },
  );
}
