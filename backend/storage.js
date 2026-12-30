import "dotenv/config";
import fs from "node:fs";
import path from "node:path";

export function externalDir(dir) {
  if (!dir || !path.isAbsolute(dir)) throw Error("Specify an absolute private directory outside the project.");
  const real = fs.realpathSync(dir);
  const relative = path.relative(fs.realpathSync(path.join(import.meta.dirname,"..")),real);
  if (!fs.statSync(real).isDirectory() || !(relative===".." || relative.startsWith(".."+path.sep) || path.isAbsolute(relative)) || real===path.parse(real).root)
    throw Error("Use a dedicated private directory outside the project.");
  return real;
}
export function databasePath() {
  const custom = process.env.NEXORA_DATA_DIR;
  if (custom !== undefined) return path.join(externalDir(custom),"scamshield.db");
  if (process.env.NODE_ENV==="production") throw Error("Production requires NEXORA_DATA_DIR on a persistent volume.");
  return path.join(import.meta.dirname,"data","private","scamshield.db");
}
export function requireFile(file) {
  const info = fs.lstatSync(file,{throwIfNoEntry:false});
  if (!info?.isFile() || !info.size) throw Error("Database missing or empty. Verify the volume or restore a snapshot.");
}
