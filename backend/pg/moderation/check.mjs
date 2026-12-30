import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import path from "node:path";
assert(
  process.env.NODE_ENV === "test" &&
    /^postgres:\/\/[^@]+@127\.0\.0\.1:\d+\/nxqa_[a-f0-9]{16}$/.test(
      process.env.DATABASE_URL,
    ),
  "Only run via pg/test.mjs",
);
const { default: router } = await import("../reputationRoutes.js");
const { default: db } = await import("../db.js");
const { dashboard } = await import("../../moderation/page.js");
const app = express();
app.use(express.json());
app.use("/api/reputation", router);
app.use("/admin", dashboard);
const srv = app.listen(0, "127.0.0.1");
await once(srv, "listening");
const root = "http://127.0.0.1:" + srv.address().port;
async function api(route, token, body, status = 200) {
  const r = await fetch(root + "/api/reputation/" + route, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type":
        route === "report"
          ? "application/vnd.nexora-report+json"
          : "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  assert.equal(r.status, status, route + " " + JSON.stringify(data));
  return data;
}
try {
  assert.equal((await fetch(root + "/admin/")).status, 200);
  const creds = (name) => ({ username: name, password: randomUUID() });
  const one = creds("moderator"),
    two = creds("reporter");
  for (const c of [one, two]) await api("register", null, c, 201);
  const a = await api("login", null, one),
    b = await api("login", null, two);
  const grant = db.prepare("INSERT INTO nx_admins(user_id) VALUES(?)");
  await grant.run(a.user.id);
  await api("moderation", null, null, 401);
  await api("moderation", b.token, null, 403);
  const story = {
    incident: "2025-12-12",
    description: "This is synthetic private evidence.",
    amount: "250.50",
    image: { w: 1, h: 1, pixels: "AQID" },
  };
  const post = (token, upiId) =>
    api("report", token, { upiId, category: "other", ...story }, 201);
  await api("report", b.token, { ...story, incident: "2025-02-31" }, 400);
  await api(
    "report",
    b.token,
    { ...story, image: { w: 2, h: 2, pixels: "bad" } },
    400,
  );
  await api("report", b.token, { ...story, amount: "-1" }, 400);

  const { reportId } = await post(b.token, "example@demo");
  const second = await post(b.token, "another@demo");
  const own = await post(a.token, "self@demo");
  const queue = await api("moderation", a.token);
  assert.equal((await api("my-reports", a.token)).rows.length, 1);
  assert.equal((await api("my-reports", b.token)).rows.length, 2);
  await api("my-reports", null, null, 401);
  const evidence = "moderation/" + reportId + "/evidence";
  await api(evidence, b.token, null, 403);
  await api("moderation/" + own.reportId + "/evidence", a.token, null, 404);
  assert.deepEqual((await api(evidence, a.token)).details, story);
  assert(!JSON.stringify(queue).includes(story.description));
  assert(
    !Buffer.from(
      (
        await db
          .prepare("SELECT sealed FROM nx_evidence WHERE report_id=?")
          .get(reportId)
      ).sealed,
    ).includes(story.description),
  );
  console.log(
    "V2 private status, image validation, encryption roundtrip and evidence access passed.",
  );

  assert.equal(queue.counts.pending, 3);
  assert(!JSON.stringify(queue).includes("example@demo"));
  const route = "moderation/" + reportId;
  const body = {
    outcome: "reviewed",
    reason: queue.reasons.reviewed[0],
    upiId: "EXAMPLE@demo",
  };
  const count = async () =>
    (await api("lookup", b.token, { upiId: body.upiId })).reviewedReportCount;
  assert.equal(await count(), 0);
  await api(route, b.token, body, 403);
  await api("moderation/" + own.reportId, a.token, body, 403);
  await api(route, a.token, { ...body, upiId: "wrong@demo" }, 400);
  await api(route, a.token, body);
  await api(route, a.token, body, 409);
  assert.equal(await count(), 1);
  assert.equal(
    (await api("my-reports", b.token)).rows.find((r) => r.id === reportId)
      .reason,
    body.reason,
  );
  await api("moderation/" + second.reportId, a.token, {
    outcome: "rejected",
    reason: queue.reasons.rejected[0],
  });
  assert.equal(
    (await api("lookup", b.token, { upiId: "another@demo" }))
      .reviewedReportCount,
    0,
  );
  assert.equal(
    (await api("moderation?state=reviewed", a.token)).rows[0].moderator,
    "moderator",
  );
  assert.equal(
    (await db.prepare("SELECT count(*) n FROM nx_reviews").get()).n,
    2,
  );
  await db.query("DELETE FROM nx_admins");
  await api("moderation", a.token, null, 403);
  console.log(
    "Isolated checks passed: access, review, rejection, duplicate, own report, lookup, audit and revocation.",
  );
} finally {
  srv.close();
  await db.close();
}
