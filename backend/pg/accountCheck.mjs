import assert from "node:assert/strict";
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
const real = globalThis.fetch,
  mail = [];
Object.assign(process.env, {
  RESEND_API_KEY: "mock",
  FAMILY_FROM: "mail@example.invalid",
});
globalThis.fetch = async (url, opts) => {
  assert.equal(url, "https://api.resend.com/emails");
  mail.push(JSON.parse(opts.body));
  return Response.json({ id: "test" });
};
const { server } = await import("./server.js");
if (!server.listening) await once(server, "listening");
const { default: db } = await import("./db.js");
const username = "sample",
  password = randomUUID(),
  email = "user@example.invalid",
  newPassword = randomUUID();
const call = async (route, body, token, status = 200) => {
  const r = await real(
    "http://127.0.0.1:" + server.address().port + "/api/reputation/" + route,
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  const data = await r.json();
  if (status === null) return r.status;
  assert.equal(r.status, status, route + " " + (data.error || r.status));
  return data;
};
async function waitFor(n) {
  for (let i = 0; i < 200 && mail.length < n; i++)
    await new Promise((r) => setTimeout(r, 10));
  assert(mail.length >= n);
}
const code = () => mail.at(-1).text.match(/[a-f0-9]{32}/)[0];
const login = async (pass = password) =>
  (await call("login", { username, password: pass })).token;
const query = () => call("account/forgot", { username, email }, null, 202);
try {
  await call("register", { username, password }, null, 201);
  const a = await login(),
    b = await login();
  const id = (await call("me", null, a)).user.id;
  await db.prepare("INSERT INTO family_mail VALUES(?,?)").run(id, email);
  const unknown = await query();
  assert.equal(mail.length, 0);
  await call("account/enrol", { email, password: "wrong password" }, a, 403);
  await call("account/enrol", { email, password }, a);
  const verify = code();
  assert(
    !JSON.stringify(
      await db.prepare("SELECT * FROM recovery_codes").get(),
    ).includes(verify),
  );
  await call("account/verify", { password, code: verify }, a);
  await call("account/verify", { password, code: verify }, a, 400);
  assert.equal(
    (await call("privacy", { action: "export", password }, a)).recoveryEmail,
    email,
  );
  assert.deepEqual(await query(), unknown);
  await waitFor(2);
  const reset = code();
  await call(
    "account/reset",
    { username, email, code: verify, newPassword },
    null,
    400,
  );
  const apply = () =>
    call(
      "account/reset",
      { username, email, code: reset, newPassword },
      null,
      null,
    );
  assert.deepEqual((await Promise.all([apply(), apply()])).sort(), [200, 400]);
  assert.equal(await apply(), 400);
  for (const token of [a, b]) await call("me", null, token, 401);
  await call("login", { username, password }, null, 401);
  const c = await login(newPassword),
    d = await login(newPassword);
  await query();
  await waitFor(3);
  const stale = code();
  await db.query("UPDATE recovery_codes SET expires=0");
  await call(
    "account/reset",
    { username, email, code: stale, newPassword: password },
    null,
    400,
  );
  const changed = randomUUID();
  await call(
    "account/password",
    { password: newPassword, newPassword: changed },
    c,
  );
  for (const token of [c, d]) await call("me", null, token, 401);
  const e = await login(changed);
  await call("account/remove", { password: changed }, e);
  assert.equal((await call("account", null, e)).email, null);
  assert.equal(
    (await db.prepare("SELECT email FROM family_mail").get()).email,
    email,
  );
  await call("account/forgot", { username, email }, null, 429);
  const other = "next@example.invalid";
  await call("account/enrol", { email: other, password: changed }, e);
  await call("account/verify", { password: changed, code: code() }, e);
  await call("account/forgot", { username, email: other }, null, 202);
  for (let i = 0; i < 5; i++)
    await call(
      "account/reset",
      { username, email: other, code: "invalid", newPassword },
      null,
      400,
    );
  await call(
    "account/reset",
    { username, email: other, code: code(), newPassword },
    null,
    400,
  );
  await call(
    "privacy",
    { action: "delete", confirmation: "DELETE " + username, password: changed },
    e,
  );
  for (const table of ["recovery_mail", "recovery_codes"])
    assert.equal(
      (await db.prepare("SELECT COUNT(*) n FROM " + table).get()).n,
      0,
    );
  console.log(
    "Account checks passed: opt-in, expiry, concurrent reset, replay, change, logout, limits, privacy and deletion. Mock email only.",
  );
} finally {
  server.close();
  await db.close();
}
