import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { externalDir, databasePath, requireFile } from "./storage.js";

const [action,source,target,...extra]=process.argv.slice(2);
if(extra.length || !source || !(action==="save" && !target || action==="restore" && target))
  throw Error("Use save BACKUP_DIRECTORY or restore ARCHIVE EMPTY_DIRECTORY.");
const secret=process.env.NEXORA_BACKUP_KEY;
if(!/^[a-f0-9]{64}$/i.test(secret||"") || secret.toLowerCase()===process.env.REPORT_FINGERPRINT_SECRET?.toLowerCase())
  throw Error("Set a separate NEXORA_BACKUP_KEY with 32 random bytes encoded as hex.");
const key=Buffer.from(secret,"hex");
const magic=Buffer.from("NXDB01");
function verify(file) {
  const db=new DatabaseSync(file,{readOnly:true});
  try {
    db.exec("PRAGMA trusted_schema=OFF");
    if(db.prepare("PRAGMA integrity_check").get().integrity_check!=="ok" ||
      db.prepare("PRAGMA foreign_key_check").get() ||
      !db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='fraud_reports'").get())
      throw Error("Snapshot failed database checks.");
  } finally { db.close(); }
}
const saving=action==="save";
const dir=externalDir(saving?source:target);
if(!saving && fs.readdirSync(dir).length) throw Error("Restore needs a new empty directory.");
const original=saving?databasePath():path.resolve(source);
requireFile(original);
if(saving && fs.realpathSync(path.dirname(original))===dir) throw Error("Use a separate backup location.");
const work=fs.mkdtempSync(path.join(saving?path.dirname(original):dir,".nx-snapshot-"));
const raw=path.join(work,"scamshield.db");
let partial;
try {
  if(saving) {
    const db=new DatabaseSync(original,{readOnly:true});
    try { await backup(db,raw); } finally { db.close(); }
    verify(raw);
    const iv=randomBytes(12);
    const cipher=createCipheriv("aes-256-gcm",key,iv);
    cipher.setAAD(magic);
    const out=path.join(dir,"nexora-"+Date.now()+"-"+randomBytes(6).toString("hex")+".nxdb");
    fs.writeFileSync(out+".part",Buffer.concat([magic,iv]),{flag:"wx",mode:0o600});
    partial=out+".part";
    await pipeline(fs.createReadStream(raw),cipher,fs.createWriteStream(partial,{flags:"a"}));
    fs.appendFileSync(partial,cipher.getAuthTag(),{flush:true});
    fs.renameSync(partial,out);
    partial=null;
    console.log("Encrypted SQLite snapshot:",out);
  } else {
    const size=fs.statSync(original).size;
    const head=Buffer.alloc(magic.length+12),tag=Buffer.alloc(16);
    const fd=fs.openSync(original,"r");
    try {
      if(size<=head.length+16 || fs.readSync(fd,head,0,head.length,0)!==head.length ||
        !head.subarray(0,magic.length).equals(magic) || fs.readSync(fd,tag,0,16,size-16)!==16)
        throw Error("Invalid archive.");
    } finally { fs.closeSync(fd); }
    const cipher=createDecipheriv("aes-256-gcm",key,head.subarray(magic.length));
    cipher.setAAD(magic);
    cipher.setAuthTag(tag);
    await pipeline(fs.createReadStream(original,{start:head.length,end:size-17}),cipher,
      fs.createWriteStream(raw,{flags:"wx",mode:0o600}));
    verify(raw);
    fs.copyFileSync(raw,path.join(dir,"scamshield.db"),fs.constants.COPYFILE_EXCL);
    console.log("Verified and restored to a separate directory. Active configuration unchanged.");
  }
} finally {
  if(partial) fs.rmSync(partial,{force:true});
  fs.rmSync(work,{recursive:true,force:true,maxRetries:5});
}
