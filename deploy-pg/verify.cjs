// From the root: node deploy-pg/verify.cjs
const { execFileSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
const password = randomBytes(24).toString("hex");
const docker = (...args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function verify() {
  require.resolve("pg", { paths: [resolve("backend")] });
  const id = docker(
    "run",
    "-d",
    "--rm",
    "--tmpfs",
    "/var/lib/postgresql/data:rw,size=384m",
    "-p",
    "127.0.0.1::5432",
    "-e",
    "POSTGRES_PASSWORD=" + password,
    "postgres:16-alpine",
  );
  if (!/^[a-f0-9]{64}$/.test(id)) throw Error("Missing test container");
  try {
    const port = docker("port", id, "5432/tcp").split(":").pop();
    for (let i = 0; i < 60; i++) {
      try {
        docker("exec", id, "pg_isready", "-h", "127.0.0.1", "-U", "postgres");
        break;
      } catch {
        if (i === 59) throw Error("Database initialization timed out");
        await delay(1000);
      }
    }
    execFileSync(process.execPath, ["backend/pg/test.mjs"], {
      stdio: "inherit",
      env: { ...process.env, NX_TEST_PORT: port, NX_TEST_PASSWORD: password },
    });
    console.log("PostgreSQL regression checks passed.");
  } finally {
    docker("stop", id);
  }
}
verify().catch((e) => {
  console.error(
    "Verification failed. Check Docker Desktop, npm ci and the first error above.",
  );
  process.exitCode = 1;
});
