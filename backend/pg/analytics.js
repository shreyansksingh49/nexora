import db from "./db.js";
import { rateLimit } from "express-rate-limit";
import { atomic } from "./moderation/store.js";

// A single counter row and at most one activity row and one vote per account.

const sql = (q) => db.prepare(q);
const prune = async () =>
  await sql("DELETE FROM nx_activity WHERE day < (CURRENT_DATE-29)").run();
export async function countScan(req, result, kind) {
  if (
    !Array.isArray(result.indicators) ||
    result.indicators.some((s) => typeof s !== "string") ||
    typeof result.explanation !== "string" ||
    !result.explanation.trim() ||
    !["HIGH_RISK", "MEDIUM_RISK", "LOW_RISK"].includes(result.verdict)
  )
    return;
  const voice = kind === "message" && req.body?.source === "voice";
  try {
    await atomic(async () => {
      await sql(
        "UPDATE nx_totals SET message=message+?, voice=voice+?, url=url+?, high=high+?",
      ).run(
        Number(kind === "message" && !voice),
        Number(voice),
        Number(kind === "url"),
        Number(result.verdict === "HIGH_RISK"),
      );
      if (req.user)
        await sql(
          "INSERT INTO nx_activity VALUES(?,CURRENT_DATE) ON CONFLICT(uid) DO UPDATE SET day=CURRENT_DATE",
        ).run(req.user.id);
    });
  } catch {
    console.warn("Usage counters unavailable");
  }
}
export async function usage() {
  const { since, message, voice, url, high } = await sql(
    "SELECT * FROM nx_totals",
  ).get();
  const n = async (q) => (await sql("SELECT count(*) AS n FROM " + q).get()).n;
  return {
    since,
    message,
    voice,
    url,
    high,
    total: message + voice + url,
    registered: await n("auth_users"),
    active: await n("nx_activity WHERE day>=(CURRENT_DATE-29)"),
    yes: await n("nx_votes WHERE answer='yes'"),
    no: await n("nx_votes WHERE answer='no'"),
  };
}
export async function feedback(router, auth) {
  await prune();
  setInterval(async () => {
    try {
      await prune();
    } catch {
      console.warn("Activity cleanup failed");
    }
  }, 3600000).unref();
  router.post(
    "/feedback",
    auth,
    rateLimit({
      limit: 12,
      windowMs: 60000,
      keyGenerator: (req) => req.user.id,
      message: { error: "Please wait before updating feedback." },
    }),
    async (req, res) => {
      const answer = req.body?.answer;
      if (!["yes", "no", "clear"].includes(answer))
        return res.status(400).json({ error: "Choose a feedback option." });
      if (answer === "clear")
        await sql("DELETE FROM nx_votes WHERE uid=?").run(req.user.id);
      else
        await sql(
          "INSERT INTO nx_votes VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET answer=excluded.answer",
        ).run(req.user.id, answer);
      res.json({ success: true });
    },
  );
}
