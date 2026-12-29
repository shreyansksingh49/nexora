import { registerPush, notifyFamily } from "./familyPush.js";
import db from "./db.js";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";
const sql = (s) => db.prepare(s);
const hour = 3600000;
const digest = (s) => createHash("sha256").update(s).digest("hex");
const mailReady = () =>
  Boolean(process.env.RESEND_API_KEY && process.env.FAMILY_FROM);
async function mail(to, subject, text) {
  if (!mailReady()) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.FAMILY_FROM,
        to: [to],
        subject,
        text,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
async function cleanup() {
  const now = Date.now();
  await sql("DELETE FROM family_links WHERE accepted=0 AND created<?").run(
    now - 72 * hour,
  );
  await sql("DELETE FROM family_events WHERE stamp<?").run(
    now - 30 * 24 * hour,
  );
  await sql("DELETE FROM family_codes WHERE expires<?").run(now);
}
export async function familyRoutes(router, auth) {
  await cleanup();
  setInterval(
    () => cleanup().catch(() => console.warn("Cleanup failed")),
    hour,
  ).unref();
  const limit = (n, windowMs = 60000, keyGenerator = (req) => req.user.id) =>
    rateLimit({
      windowMs,
      limit: n,
      keyGenerator,
      legacyHeaders: false,
      message: { error: "Please try again later." },
    });
  router.use("/family", auth, limit(50));
  registerPush(router);
  router.get("/family", async (req, res) => {
    await cleanup();
    const u = req.user.id;
    const links =
      await sql(`SELECT l.id,l.accepted,l.enabled,l.sender=? AS outgoing,a.username
   FROM family_links l JOIN auth_users a ON a.id=CASE WHEN sender=? THEN recipient ELSE sender END
   WHERE sender=? OR recipient=? ORDER BY created DESC`).all(u, u, u, u);
    const events =
      await sql(`SELECT e.stamp,e.delivery,l.sender=? AS outgoing,a.username
   FROM family_events e JOIN family_links l ON l.id=e.link
   JOIN auth_users a ON a.id=CASE WHEN sender=? THEN recipient ELSE sender END
   WHERE sender=? OR recipient=? ORDER BY stamp DESC LIMIT 20`).all(u, u, u, u);
    res.json({
      links,
      events,
      mailReady: mailReady(),
      email: (await sql("SELECT email FROM family_mail WHERE uid=?").get(u))
        ?.email,
    });
  });
  router.post("/family/invite", limit(8, hour), async (req, res) => {
    await cleanup();
    const u = req.user.id,
      name = String(req.body?.username || "")
        .trim()
        .toLowerCase();
    const other = (
      await sql("SELECT id FROM auth_users WHERE username=?").get(name)
    )?.id;
    const added = await db.atomic(async () => {
      const full =
        (await sql("SELECT count(*) n FROM family_links WHERE sender=?").get(u))
          .n >= 5;
      if (
        !other ||
        other === u ||
        full ||
        (
          await sql(
            "SELECT count(*) n FROM family_links WHERE recipient=?",
          ).get(other)
        ).n >= 20 ||
        !(
          await sql(
            "INSERT INTO family_links(id,sender,recipient,created) VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
          ).run(randomUUID(), u, other, Date.now())
        ).changes
      )
        return false;
      return true;
    });
    if (!added)
      return res
        .status(400)
        .json({
          error: "Check the username, existing invitations and contact limit.",
        });
    res.json({
      message: "Invited. Ask them to open Community within 72 hours.",
    });
  });
  router.post("/family/change", async (req, res) => {
    await cleanup();
    const u = req.user.id,
      { id, action } = req.body || {};
    const commands = {
      accept:
        "UPDATE family_links SET accepted=1 WHERE id=? AND recipient=? AND accepted=0",
      enable:
        "UPDATE family_links SET enabled=1 WHERE id=? AND sender=? AND accepted=1",
      pause:
        "UPDATE family_links SET enabled=0 WHERE id=? AND sender=? AND accepted=1",
      remove: "DELETE FROM family_links WHERE id=? AND ? IN (sender,recipient)",
    };
    if (
      typeof id !== "string" ||
      typeof action !== "string" ||
      !Object.hasOwn(commands, action) ||
      !(await sql(commands[action]).run(id, u)).changes
    )
      return res
        .status(403)
        .json({ error: "Action unavailable. Refresh your contacts." });
    res.json({ message: "Contacts updated." });
  });
  router.post(
    "/family/code",
    limit(3, hour),
    limit(3, hour, (r) => digest(String(r.body?.email).trim().toLowerCase())),
    async (req, res) => {
      const email = String(req.body?.email || "")
        .trim()
        .toLowerCase();
      if (
        !mailReady() ||
        email.length > 254 ||
        !/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)
      )
        return res
          .status(400)
          .json({ error: "Email unavailable or address invalid." });
      const code = randomBytes(8).toString("hex");
      await sql(
        "INSERT INTO family_codes VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET email=excluded.email,hash=excluded.hash,expires=excluded.expires",
      ).run(req.user.id, email, digest(code), Date.now() + 600000);
      if (
        !(await mail(
          email,
          "Confirm NEXORA family alerts",
          "Enter this code in your own NEXORA account within 10 minutes: " +
            code +
            ". Do not share it. Ignore if unexpected.",
        ))
      )
        return res
          .status(502)
          .json({ error: "Email provider unavailable. Try later." });
      res.json({ message: "Check your email for a 10-minute code." });
    },
  );
  router.post("/family/verify", limit(8, hour), async (req, res) => {
    const u = req.user.id;
    const row = await sql(
      "DELETE FROM family_codes WHERE uid=? AND hash=? AND expires>? RETURNING email",
    ).get(u, digest(String(req.body?.code || "").trim()), Date.now());
    if (
      !row ||
      !(
        await sql(
          "INSERT INTO family_mail VALUES(?,?) ON CONFLICT DO NOTHING",
        ).run(u, row.email)
      ).changes
    )
      return res
        .status(400)
        .json({ error: "Check code or remove any existing email first." });

    res.json({ message: "Email alerts enabled." });
  });
  router.post("/family/unsubscribe", async (req, res) => {
    for (const table of ["family_mail", "family_codes"])
      await sql("DELETE FROM " + table + " WHERE uid=?").run(req.user.id);
    res.json({ message: "Email removed." });
  });
}
// Called only after a successful message prediction. Never pass the scanned content.
export async function recordAlert(req, verdict) {
  if (verdict !== "HIGH_RISK") return;
  const token = /^Bearer ([a-f0-9]{64})$/i.exec(
    req.get("Authorization") || "",
  )?.[1];
  if (!token) return;
  const now = Date.now();
  const sender = await sql(
    "SELECT a.id,a.username FROM auth_sessions s JOIN auth_users a ON a.id=s.user_id WHERE token_hash=? AND expires_at>?",
  ).get(digest(token), now);
  if (!sender) return;
  const jobs = await db.atomic(async () => {
    const jobs = [];
    const links =
      await sql(`SELECT l.id,m.email FROM family_links l LEFT JOIN family_mail m ON m.uid=l.recipient
 WHERE sender=? AND accepted=1 AND enabled=1 AND NOT EXISTS
 (SELECT 1 FROM family_events e WHERE e.link=l.id AND e.stamp>?)`).all(
        sender.id,
        now - 900000,
      );
    for (const l of links) {
      const id = randomUUID(),
        send = l.email && mailReady();
      await sql("INSERT INTO family_events VALUES(?,?,?,?)").run(
        id,
        l.id,
        now,
        send ? "Email pending" : "In app",
      );
      jobs.push({ id, l, send });
    }
    return jobs;
  });
  for (const { id, l, send } of jobs) {
    void notifyFamily(l.id).catch(() => console.warn("Push unavailable"));
    if (send)
      void mail(
        l.email,
        "NEXORA family alert",
        sender.username +
          " received a high-risk message warning. Check in directly. This is not proof of fraud. Never share a PIN or OTP. Manage alerts in Community → Family alerts.",
      )
        .then(
          async (ok) =>
            await sql("UPDATE family_events SET delivery=? WHERE id=?").run(
              ok ? "Email accepted" : "Email unconfirmed",
              id,
            ),
        )
        .catch(() => console.warn("Family email status unavailable"));
  }
}
