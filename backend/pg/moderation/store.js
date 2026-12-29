import db from "../db.js";
export const atomic = db.atomic;
export const isAdmin = async (id) =>
  !!(await db.prepare("SELECT 1 FROM nx_admins WHERE user_id=?").get(id));
