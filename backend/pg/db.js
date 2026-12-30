import "dotenv/config";
import pg from "pg";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";

const url = new URL(process.env.DATABASE_URL);
if (
  !["postgresql:", "postgres:"].includes(url.protocol) ||
  url.search ||
  url.hash ||
  url.port === "6543"
)
  throw Error(
    "Use a PostgreSQL direct or session URL, without query parameters. Encode the password.",
  );
const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
const ca = process.env.NEXORA_PG_CA_FILE;
const ssl =
  local && process.env.NODE_ENV !== "production"
    ? false
    : {
        rejectUnauthorized: true,
        ...(ca ? { ca: readFileSync(ca, "utf8") } : {}),
      };
const types = {
  getTypeParser(oid, format) {
    if (oid === 20)
      return (value) => {
        const x = Number(value);
        if (!Number.isSafeInteger(x))
          throw RangeError("Database integer exceeds JS range");
        return x;
      };
    if (oid === 1082) return (value) => value;
    return pg.types.getTypeParser(oid, format);
  },
};
const pool = new pg.Pool({
  host: url.hostname.replace(/^\[|\]$/g, ""),
  port: Number(url.port || 5432),
  database: decodeURIComponent(url.pathname.slice(1)),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  types,
  ssl,
  max: 4,
  connectionTimeoutMillis: 7000,
  idleTimeoutMillis: 25000,
  onConnect: async (client) => {
    await client.query(
      "SET search_path TO pg_catalog,nexora; SET TIME ZONE 'UTC'; SET statement_timeout='12s'; SET idle_in_transaction_session_timeout='20s'",
    );
  },
});
pool.on("error", () => console.warn("PostgreSQL idle connection lost"));
const scope = new AsyncLocalStorage();
const query = (sql, args) => (scope.getStore() || pool).query(sql, args);
async function atomic(fn) {
  if (scope.getStore()) return fn();
  const c = await pool.connect();
  let discard = false;
  try {
    await c.query("BEGIN");
    // Serialize the demo's multi-step writes on one transaction-scoped lock.
    await c.query("SELECT pg_advisory_xact_lock(530912)");
    const value = await scope.run(c, fn);
    await c.query("COMMIT");
    return value;
  } catch (err) {
    try {
      await c.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw err;
  } finally {
    c.release(discard);
  }
}
// Internal SQL templates only. No question marks in quoted SQL literals.
function prepare(sql) {
  let i = 0;
  const command = sql.replaceAll("?", () => "$" + ++i);
  const run = async (args) => {
    if (args.length !== i) throw Error("Invalid query argument count");
    return query(command, args);
  };
  return {
    get: async (...args) => (await run(args)).rows[0],
    all: async (...args) => (await run(args)).rows,
    run: async (...args) => ({ changes: (await run(args)).rowCount }),
  };
}
export default {
  atomic,
  prepare,
  query,
  close: () => pool.end(),
  async health() {
    const r = await query(
      "SELECT singleton FROM nexora.nx_totals WHERE singleton=1",
    );
    if (!r.rowCount) throw Error("Initialize schema");
  },
};
