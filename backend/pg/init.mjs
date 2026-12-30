import { readFileSync } from "node:fs";
import db from "./db.js";
try {
  await db.query(
    readFileSync(new URL("./schema.sql", import.meta.url), "utf8"),
  );
  await db.health();
  console.log("NEXORA PostgreSQL schema ready");
} finally {
  await db.close();
}
