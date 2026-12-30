import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {randomBytes} from "node:crypto";
assert(process.env.NX_TEST_DIR===process.cwd() && path.basename(process.cwd()).startsWith(".nx-check-"));
fs.mkdirSync("app/backend",{recursive:true});
for(const f of ["db.js","storage.js","snapshot.mjs"]) fs.copyFileSync(f,"app/backend/"+f);
for(const name of ["archive","empty","recovered"]) fs.mkdirSync(name);
const env={...process.env,NEXORA_BACKUP_KEY:randomBytes(32).toString("hex")};
function run(args,ok=true,opts={}) {
  const r=spawnSync(process.execPath,args,{env:{...env,...opts},encoding:"utf8",timeout:15000});
  if(r.error) throw r.error;
  if(ok) assert.equal(r.status,0,r.stderr); else assert.equal(r.status,1);
}
const open=["app/backend/db.js"];
const prod={NODE_ENV:"production"};
run(open,false,prod);
run(open,false,{...prod,NEXORA_DATA_DIR:path.resolve("empty")});
run(open,false,{NEXORA_DATA_DIR:"relative"});
const {default:db}=await import("./app/backend/db.js");
try {
  db.exec("CREATE TABLE trial(value TEXT); INSERT INTO trial VALUES ('wal-test-row')");
  const cmd="app/backend/snapshot.mjs";
  run([cmd,"save",path.resolve("archive")]);
  const file=path.resolve("archive",fs.readdirSync("archive")[0]);
  const restore=[cmd,"restore",file,path.resolve("recovered")];
  run(restore,false,{NEXORA_BACKUP_KEY:randomBytes(32).toString("hex")});
  assert.deepEqual(fs.readdirSync("recovered"),[]);
  run(restore);
  run(restore,false);
  run(["--input-type=module","-e",'import db from "./app/backend/db.js"; if(db.prepare("SELECT value FROM trial").get().value!=="wal-test-row")process.exit(1); db.close()'],true,{...prod,NEXORA_DATA_DIR:path.resolve("recovered")});
  const bytes=fs.readFileSync(file);
  bytes[100]^=1;
  fs.writeFileSync(file,bytes);
  run([cmd,"restore",file,path.resolve("empty")],false);
  assert.deepEqual(fs.readdirSync("empty"),[]);
  console.log("Storage checks passed: production guards, WAL snapshot, restore, wrong key, overwrite and tamper rejection.");
} finally { db.close(); }
