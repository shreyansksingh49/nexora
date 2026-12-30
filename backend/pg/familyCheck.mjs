import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
assert(
  process.env.NODE_ENV === "test" &&
    /^postgres:\/\/[^@]+@127\.0\.0\.1:\d+\/nxqa_[a-f0-9]{16}$/.test(
      process.env.DATABASE_URL,
    ),
  "Only run via pg/test.mjs",
);
Object.assign(process.env, {
  PORT: "0",
  NEXORA_HOST: "127.0.0.1",
  NODE_ENV: "test",
  NEXORA_ORIGINS: "http://localhost:5173",
  REPORT_FINGERPRINT_SECRET: randomBytes(32).toString("hex"),
  RESEND_API_KEY: "mock",
  FAMILY_FROM: "test@example.invalid",
  AI_SERVICE_URL: "http://ai.invalid",
});
const real = globalThis.fetch,
  mail = [];
let malformed = false;
let verdict = "HIGH_RISK";
globalThis.fetch = async (url, options) => {
  if (url === "http://ai.invalid/predict")
    return Response.json(
      malformed
        ? { verdict }
        : { verdict, indicators: [], explanation: "Example" },
    );
  assert.equal(url, "https://api.resend.com/emails");
  mail.push(JSON.parse(options.body));
  return Response.json({ id: "mock" });
};
const { server } = await import("./server.js");
if (!server.listening) await once(server, "listening");
const root = "http://127.0.0.1:" + server.address().port + "/api/";
const call = async (path, token, body, status = 200) => {
  const r = await real(
    root + (path === "scan/message" ? path : "reputation/" + path),
    {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  assert.equal(r.status, status, path);
  return r.json();
};
try {
  const users = [];
  for (const username of ["alice", "bobby", "carol"]) {
    const creds = { username, password: randomUUID() };
    await call("register", null, creds, 201);
    users.push((await call("login", null, creds)).token);
  }
  const [a, b, c] = users;
  const scan = (token) =>
    call("scan/message", token, { message: "private-sample" });
  const state = (t) => call("family", t);
  await call("family", null, null, 401);
  await call("family/invite", a, { username: "alice" }, 400);
  await call("family/invite", a, { username: "bobby" });
  const id = (await state(b)).links[0].id;
  const change = (token, action, status) =>
    call("family/change", token, { id, action }, status);
  await change(a, "accept", 403);
  await change(a, "enable", 403);
  await change(c, "accept", 403);
  await change(b, "accept");
  await scan(a);
  assert.equal((await state(b)).events.length, 0);
  await change(a, "enable");
  await call("family/code", b, { email: "recipient@example.invalid" });
  const code = mail[0].text.match(/[a-f0-9]{16}/)[0];
  await call("family/verify", b, { code: "wrong" }, 400);
  await call("family/verify", b, { code });
  await scan(null);
  verdict = "LOW_RISK";
  await scan(a);
  assert.equal(mail.length, 1);
  verdict = "HIGH_RISK";
  malformed = true;
  const { usage } = await import("./analytics.js");
  const before = await usage();
  await call("scan/message", a, { message: "private-sample" }, 502);
  assert.equal(mail.length, 1);
  assert.equal((await state(b)).events.length, 0);
  assert.deepEqual(await usage(), before);
  malformed = false;
  await scan(a);
  await scan(a);
  assert.equal(mail.length, 2);
  assert(!JSON.stringify(mail).includes("private-sample"));
  assert.equal((await state(b)).events.length, 1);
  assert.equal((await state(c)).events.length, 0);
  assert(!JSON.stringify(await state(a)).includes("recipient@"));
  await change(b, "remove");
  await scan(a);
  assert.equal((await state(a)).events.length, 0);
  assert.equal(mail.length, 2);
  console.log(
    "Family checks passed with simulated AI and email. No external mail sent.",
  );
} finally {
  server.close();
  await (await import("./db.js")).default.close();
}
