import webpush from "web-push";
import db from "./db.js";
import { randomUUID } from "node:crypto";
const settings = () => {
  const {
    NX_PUSH_CONTACT: subject,
    NX_PUSH_PUBLIC: publicKey,
    NX_PUSH_PRIVATE: privateKey,
  } = process.env;
  return subject && publicKey && privateKey
    ? { subject, publicKey, privateKey }
    : null;
};
function valid(s) {
  try {
    if (typeof s?.endpoint !== "string" || s.endpoint.length > 2048)
      return false;
    const url = new URL(s.endpoint);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      url.href === s.endpoint &&
      [
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
      ].includes(url.hostname) &&
      url.pathname.length > 8 &&
      typeof s.keys?.p256dh === "string" &&
      typeof s.keys?.auth === "string" &&
      /^[\w-]{87}$/.test(s.keys.p256dh) &&
      /^[\w-]{22}$/.test(s.keys.auth)
    );
  } catch {
    return false;
  }
}
const sql = (s) => db.prepare(s);
export function registerPush(router) {
  router.get("/family/push", async (req, res) =>
    res.json({
      publicKey: settings()?.publicKey || null,
      devices: (
        await sql("SELECT count(*) n FROM family_push WHERE uid=?").get(
          req.user.id,
        )
      ).n,
    }),
  );
  router.post("/family/push", async (req, res) => {
    const { action, subscription: s } = req.body || {},
      uid = req.user.id;
    if (action === "clear") {
      await sql("DELETE FROM family_push WHERE uid=?").run(uid);
      return res.json({
        message: "Push disabled on all devices for this account.",
      });
    }
    if (!valid(s))
      return res
        .status(400)
        .json({ error: "Unsupported push service or invalid subscription." });
    const existing = await sql(
      "SELECT uid FROM family_push WHERE endpoint=?",
    ).get(s.endpoint);
    if (action === "status")
      return res.json({ enabled: existing?.uid === uid });
    if (action === "off") {
      await sql("DELETE FROM family_push WHERE endpoint=? AND uid=?").run(
        s.endpoint,
        uid,
      );
      return res.json({ message: "Disabled for this browser." });
    }
    if (action !== "on" || !settings())
      return res.status(400).json({ error: "Push is not configured." });
    if (existing && existing.uid !== uid)
      return res
        .status(409)
        .json({
          error:
            "Disable notifications from the other account on this browser first.",
        });
    if (
      !existing &&
      (await sql("SELECT count(*) n FROM family_push WHERE uid=?").get(uid))
        .n >= 4
    )
      return res
        .status(409)
        .json({
          error: "Four devices already registered. Clear devices first.",
        });
    await sql(
      "INSERT INTO family_push VALUES(?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET id=excluded.id,keys=excluded.keys WHERE family_push.uid=excluded.uid",
    ).run(
      randomUUID(),
      uid,
      s.endpoint,
      JSON.stringify({ auth: s.keys.auth, p256dh: s.keys.p256dh }),
    );
    res.json({ message: "Browser alerts enabled." });
  });
}
export async function notifyFamily(link) {
  const vapidDetails = settings();
  if (!vapidDetails) return;
  const rows = await sql(
    "SELECT p.* FROM family_push p JOIN family_links l ON p.uid=l.recipient WHERE l.id=? AND l.accepted=1 AND l.enabled=1",
  ).all(link);
  await Promise.all(
    rows.map(async (row) => {
      try {
        const s = { endpoint: row.endpoint, keys: JSON.parse(row.keys) };
        if (valid(s))
          await webpush.sendNotification(s, "family", {
            vapidDetails,
            TTL: 300,
            timeout: 6000,
          });
      } catch (e) {
        if ([404, 410].includes(e.statusCode))
          await sql("DELETE FROM family_push WHERE id=?").run(row.id);
        else console.warn("Family push unconfirmed");
      }
    }),
  );
}
