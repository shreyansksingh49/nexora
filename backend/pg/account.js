import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import db from "./db.js";
import { atomic } from "./moderation/store.js";

const sql = (text) => db.prepare(text);
const minutes = 60000;
const digest = (code) => createHash("sha256").update(code).digest("hex");
const address = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";
const validMail = (s) =>
  s.length <= 254 && /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]+\.[a-z]{2,63}$/.test(s);
const validPass = (s) =>
  typeof s === "string" && s.length >= 12 && s.length <= 128;
const sender = () => process.env.RECOVERY_FROM || process.env.FAMILY_FROM;
const ready = () => Boolean(sender() && process.env.RESEND_API_KEY);
const invalid = "Invalid or expired code. Request a new code if needed.";
const expired = "Session changed. Please sign in again.";
const fail = (res, status, error) => res.status(status).json({ error });
async function active(req) {
  return await sql(
    "SELECT 1 FROM auth_sessions WHERE token_hash=? AND user_id=? AND expires_at>?",
  ).get(req.sessionHash, req.user.id, Date.now());
}
function limiter(limit, options = {}) {
  return rateLimit({
    windowMs: 15 * minutes,
    limit,
    legacyHeaders: false,
    standardHeaders: "draft-7",
    message: { error: "Too many attempts. Please try again later." },
    ...options,
  });
}
async function deliver(email, purpose, code) {
  const action =
    purpose === "verify"
      ? "verify this recovery address"
      : "reset your password";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: sender(),
        to: [email],
        subject:
          purpose === "verify"
            ? "Verify your NEXORA recovery email"
            : "NEXORA password reset",
        text:
          "Your NEXORA code to " +
          action +
          ":\n\n" +
          code +
          "\n\nExpires in 10 minutes. Enter it only in NEXORA. Never share it. If you did not request this, ignore this email.",
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
async function issue(uid, purpose, email) {
  const now = Date.now();
  const previous = await sql(
    "SELECT issued FROM recovery_codes WHERE uid=? AND purpose=?",
  ).get(uid, purpose);
  if (previous && previous.issued > now - minutes) return null;
  const code = randomBytes(16).toString("hex"),
    hash = digest(code);
  const inserted = await sql(
    "INSERT INTO recovery_codes VALUES(?,?,?,?,?,?,0) ON CONFLICT(uid,purpose) DO UPDATE SET email=excluded.email,digest=excluded.digest,issued=excluded.issued,expires=excluded.expires,attempts=excluded.attempts WHERE recovery_codes.issued<=excluded.issued-60000",
  ).run(uid, purpose, email, hash, now, now + 10 * minutes);
  if (!inserted.changes) return null;
  return deliver(email, purpose, code).then(async (sent) => {
    if (!sent)
      await sql(
        "DELETE FROM recovery_codes WHERE uid=? AND purpose=? AND digest=?",
      ).run(uid, purpose, hash);
    return sent;
  });
}
async function check(uid, purpose, input) {
  const row = await sql(
    "SELECT * FROM recovery_codes WHERE uid=? AND purpose=? AND expires>? AND attempts<5 FOR UPDATE",
  ).get(uid, purpose, Date.now());
  if (!row) return null;
  const code = address(input);
  if (
    !timingSafeEqual(
      Buffer.from(row.digest, "hex"),
      Buffer.from(digest(code), "hex"),
    )
  ) {
    await sql(
      "UPDATE recovery_codes SET attempts=attempts+1 WHERE uid=? AND purpose=?",
    ).run(uid, purpose);
    return null;
  }
  return row;
}
async function replace(uid, hash, salt) {
  await sql("UPDATE auth_users SET password_hash=?,salt=? WHERE id=?").run(
    hash,
    salt,
    uid,
  );
  await sql("DELETE FROM recovery_codes WHERE uid=?").run(uid);
  await sql("DELETE FROM auth_sessions WHERE user_id=?").run(uid);
}
export async function accountRoutes(router, auth, hashPassword) {
  const cleanup = async () =>
    await sql("DELETE FROM recovery_codes WHERE expires<=?").run(Date.now());
  await cleanup();
  setInterval(
    () => cleanup().catch(() => console.warn("Cleanup failed")),
    10 * minutes,
  ).unref();
  const byUser = limiter(10, { keyGenerator: (req) => req.user.id });
  const byAddress = limiter(4, {
    keyGenerator: (req) => digest(address(req.body?.email)),
  });
  const ip = limiter(30);
  async function recheck(req, res, next) {
    const pw = req.body?.password;
    const row = await sql(
      "SELECT password_hash,salt FROM auth_users WHERE id=?",
    ).get(req.user.id);
    if (
      !row ||
      !validPass(pw) ||
      !timingSafeEqual(
        await hashPassword(pw, row.salt),
        Buffer.from(row.password_hash, "hex"),
      )
    )
      return fail(res, 403, "Check your current password.");
    if (!(await active(req))) return fail(res, 401, expired);
    next();
  }
  router.get("/account", auth, async (req, res) => {
    const mail = (
      await sql("SELECT email FROM recovery_mail WHERE uid=?").get(req.user.id)
    )?.email;
    res.json({
      configured: ready(),
      email: mail ? mail[0] + "***@" + mail.split("@")[1] : null,
    });
  });
  router.post(
    "/account/enrol",
    auth,
    ip,
    byUser,
    recheck,
    byAddress,
    async (req, res) => {
      const email = address(req.body.email);
      if (!validMail(email))
        return fail(res, 400, "Enter a valid email address.");
      if (!ready())
        return fail(res, 503, "Recovery email delivery is unavailable.");
      const sent = await issue(req.user.id, "verify", email);
      if (sent === null)
        return fail(
          res,
          429,
          "Wait one minute before requesting another code.",
        );
      if (!sent)
        return fail(res, 503, "Email delivery failed. Try again later.");
      res.json({ success: true });
    },
  );
  router.post(
    "/account/verify",
    auth,
    ip,
    byUser,
    recheck,
    async (req, res) => {
      const id = req.user.id;
      const email = await atomic(async () => {
        if (!(await active(req))) return null;
        const row = await check(id, "verify", req.body.code);
        if (!row) return null;
        await sql(
          "INSERT INTO recovery_mail VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET email=excluded.email",
        ).run(id, row.email);
        await sql("DELETE FROM recovery_codes WHERE uid=?").run(id);
        return row.email;
      });
      if (!email) return fail(res, 400, invalid);
      res.json({ success: true });
    },
  );
  router.post(
    "/account/remove",
    auth,
    ip,
    byUser,
    recheck,
    async (req, res) => {
      await atomic(async () => {
        for (const table of ["recovery_codes", "recovery_mail"])
          await sql("DELETE FROM " + table + " WHERE uid=?").run(req.user.id);
      });
      res.json({ success: true });
    },
  );
  router.post(
    "/account/password",
    auth,
    ip,
    byUser,
    recheck,
    async (req, res) => {
      const { password, newPassword } = req.body;
      if (!validPass(newPassword) || newPassword === password)
        return fail(
          res,
          400,
          "Choose a different password of 12–128 characters.",
        );
      const salt = randomBytes(16).toString("hex");
      const hash = (await hashPassword(newPassword, salt)).toString("hex");
      if (
        !(await atomic(async () => {
          if (!(await active(req))) return false;
          await replace(req.user.id, hash, salt);
          return true;
        }))
      )
        return fail(res, 401, expired);
      res.json({ success: true });
    },
  );
  const match = async (req) =>
    await sql(
      "SELECT u.id FROM auth_users u JOIN recovery_mail m ON m.uid=u.id WHERE u.username=? AND m.email=?",
    ).get(address(req.body?.username), address(req.body?.email));
  router.post("/account/forgot", ip, byAddress, async (req, res) => {
    if (!ready())
      return fail(res, 503, "Recovery email delivery is unavailable.");
    const user = await match(req);
    res
      .status(202)
      .json({
        message:
          "If the username and verified recovery email match, check your inbox. Codes expire in 10 minutes.",
      });
    if (user)
      void issue(user.id, "reset", address(req.body.email))?.catch(() =>
        console.warn("Recovery delivery unavailable."),
      );
  });
  router.post("/account/reset", ip, limiter(12), async (req, res) => {
    const { newPassword, code } = req.body ?? {};
    if (!validPass(newPassword))
      return fail(res, 400, "Use 12–128 characters.");
    const user = await match(req);
    const row = user && (await check(user.id, "reset", code));
    if (!row) return fail(res, 400, invalid);
    const salt = randomBytes(16).toString("hex");
    const hash = (await hashPassword(newPassword, salt)).toString("hex");
    // Consume and rotate in one transaction, including after concurrent reset attempts.
    const done = await atomic(async () => {
      if (
        !(
          await sql(
            "DELETE FROM recovery_codes WHERE uid=? AND purpose='reset' AND digest=? AND expires>? AND attempts<5",
          ).run(user.id, row.digest, Date.now())
        ).changes
      )
        return false;
      await replace(user.id, hash, salt);
      return true;
    });
    if (!done) return fail(res, 400, invalid);
    res.json({ success: true });
  });
}
