import db from "../db.js";
import { atomic } from "./store.js";
const [, , action, name] = process.argv;
if (!["grant", "revoke"].includes(action) || !name)
  throw Error("Use node moderation/role.js grant|revoke username");
const user = await db
  .prepare("SELECT id,username FROM auth_users WHERE username=?")
  .get(name.trim().toLowerCase());
if (!user)
  throw Error(
    "Account missing. Register your own account under Community first.",
  );
await atomic(async () => {
  await db
    .prepare(
      action === "grant"
        ? "INSERT INTO nx_admins(user_id) VALUES (?) ON CONFLICT DO NOTHING"
        : "DELETE FROM nx_admins WHERE user_id=?",
    )
    .run(user.id);
  await db.prepare("DELETE FROM auth_sessions WHERE user_id=?").run(user.id);
});
console.log(
  user.username,
  action === "grant" ? "is now a moderator." : "is no longer a moderator.",
  "Sign in again.",
);
await db.close();
