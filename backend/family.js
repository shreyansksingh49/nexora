import {registerPush,notifyFamily} from "./familyPush.js";
import db from "./db.js";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";
const sql=s=>db.prepare(s);
const hour=3600000;
const digest=s=>createHash("sha256").update(s).digest("hex");
const mailReady=()=>Boolean(process.env.RESEND_API_KEY && process.env.FAMILY_FROM);
async function mail(to,subject,text){
 if(!mailReady())return false;
 try{
  const response=await fetch("https://api.resend.com/emails",{
   method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
   headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},
   body:JSON.stringify({from:process.env.FAMILY_FROM,to:[to],subject,text})
  });
  return response.ok;
 }catch{return false}
}
function cleanup(){
 const now=Date.now();
 sql("DELETE FROM family_links WHERE accepted=0 AND created<?").run(now-72*hour);
 sql("DELETE FROM family_events WHERE stamp<?").run(now-30*24*hour);
 sql("DELETE FROM family_codes WHERE expires<?").run(now);
}
export function familyRoutes(router,auth){
 db.exec(`
 CREATE TABLE IF NOT EXISTS family_links(
 id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL,
 created INTEGER NOT NULL, accepted INTEGER DEFAULT 0, enabled INTEGER DEFAULT 0,
 UNIQUE(sender,recipient), CHECK(sender<>recipient));
 CREATE TABLE IF NOT EXISTS family_events(
 id TEXT PRIMARY KEY, link TEXT NOT NULL REFERENCES family_links(id) ON DELETE CASCADE,
 stamp INTEGER NOT NULL, delivery TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS family_by_link ON family_events(link,stamp);
 CREATE TABLE IF NOT EXISTS family_mail(uid TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS family_codes(uid TEXT PRIMARY KEY,email TEXT,hash TEXT,expires INTEGER);
 `);
 cleanup();
 setInterval(cleanup,hour).unref();
 const limit=(n,windowMs=60000,keyGenerator=req=>req.user.id)=>rateLimit({
  windowMs,limit:n,keyGenerator,legacyHeaders:false,message:{error:"Please try again later."}});
 router.use("/family",auth,limit(50));
 registerPush(router);
 router.get("/family",(req,res)=>{
  cleanup();
  const u=req.user.id;
  const links=sql(`SELECT l.id,l.accepted,l.enabled,l.sender=? AS outgoing,a.username
   FROM family_links l JOIN auth_users a ON a.id=CASE WHEN sender=? THEN recipient ELSE sender END
   WHERE sender=? OR recipient=? ORDER BY created DESC`).all(u,u,u,u);
  const events=sql(`SELECT e.stamp,e.delivery,l.sender=? AS outgoing,a.username
   FROM family_events e JOIN family_links l ON l.id=e.link
   JOIN auth_users a ON a.id=CASE WHEN sender=? THEN recipient ELSE sender END
   WHERE sender=? OR recipient=? ORDER BY stamp DESC LIMIT 20`).all(u,u,u,u);
  res.json({links,events,mailReady:mailReady(),email:sql("SELECT email FROM family_mail WHERE uid=?").get(u)?.email});
 });
 router.post("/family/invite",limit(8,hour),(req,res)=>{
  cleanup();
  const u=req.user.id,name=String(req.body?.username||"").trim().toLowerCase();
  const other=sql("SELECT id FROM auth_users WHERE username=?").get(name)?.id;
  const full=sql("SELECT count(*) n FROM family_links WHERE sender=?").get(u).n>=5;
  if(!other||other===u||full||sql("SELECT count(*) n FROM family_links WHERE recipient=?").get(other).n>=20||
   !sql("INSERT OR IGNORE INTO family_links(id,sender,recipient,created) VALUES(?,?,?,?)").run(randomUUID(),u,other,Date.now()).changes)
   return res.status(400).json({error:"Check the username, existing invitations and contact limit."});
  res.json({message:"Invited. Ask them to open Community within 72 hours."});
 });
 router.post("/family/change",(req,res)=>{
  cleanup();
  const u=req.user.id,{id,action}=req.body||{};
  const commands={
   accept:"UPDATE family_links SET accepted=1 WHERE id=? AND recipient=? AND accepted=0",
   enable:"UPDATE family_links SET enabled=1 WHERE id=? AND sender=? AND accepted=1",
   pause:"UPDATE family_links SET enabled=0 WHERE id=? AND sender=? AND accepted=1",
   remove:"DELETE FROM family_links WHERE id=? AND ? IN (sender,recipient)"
  };
  if(typeof id!=="string"||typeof action!=="string"||!Object.hasOwn(commands,action)||!sql(commands[action]).run(id,u).changes)
   return res.status(403).json({error:"Action unavailable. Refresh your contacts."});
  res.json({message:"Contacts updated."});
 });
 router.post("/family/code",limit(3,hour),limit(3,hour,r=>digest(String(r.body?.email).trim().toLowerCase())),async(req,res)=>{
  const email=String(req.body?.email||"").trim().toLowerCase();
  if(!mailReady()||email.length>254||!/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))
   return res.status(400).json({error:"Email unavailable or address invalid."});
  const code=randomBytes(8).toString("hex");
  sql("INSERT OR REPLACE INTO family_codes VALUES(?,?,?,?)").run(req.user.id,email,digest(code),Date.now()+600000);
  if(!await mail(email,"Confirm NEXORA family alerts","Enter this code in your own NEXORA account within 10 minutes: "+code+". Do not share it. Ignore if unexpected."))
   return res.status(502).json({error:"Email provider unavailable. Try later."});
  res.json({message:"Check your email for a 10-minute code."});
 });
 router.post("/family/verify",limit(8,hour),(req,res)=>{
  const u=req.user.id;
  const row=sql("SELECT email FROM family_codes WHERE uid=? AND hash=? AND expires>?").get(u,digest(String(req.body?.code||"").trim()),Date.now());
  if(!row||!sql("INSERT OR IGNORE INTO family_mail VALUES(?,?)").run(u,row.email).changes)
   return res.status(400).json({error:"Check code or remove any existing email first."});
  sql("DELETE FROM family_codes WHERE uid=?").run(u);
  res.json({message:"Email alerts enabled."});
 });
 router.post("/family/unsubscribe",(req,res)=>{
  for(const table of ["family_mail","family_codes"])sql("DELETE FROM "+table+" WHERE uid=?").run(req.user.id);
  res.json({message:"Email removed."});
 });
}
// Called only after a successful message prediction. Never pass the scanned content.
export function recordAlert(req,verdict){
 if(verdict!=="HIGH_RISK")return;
 const token=/^Bearer ([a-f0-9]{64})$/i.exec(req.get("Authorization")||"")?.[1];
 if(!token)return;
 const now=Date.now();
 const sender=sql("SELECT a.id,a.username FROM auth_sessions s JOIN auth_users a ON a.id=s.user_id WHERE token_hash=? AND expires_at>?").get(digest(token),now);
 if(!sender)return;
 const links=sql(`SELECT l.id,m.email FROM family_links l LEFT JOIN family_mail m ON m.uid=l.recipient
 WHERE sender=? AND accepted=1 AND enabled=1 AND NOT EXISTS
 (SELECT 1 FROM family_events e WHERE e.link=l.id AND e.stamp>?)`).all(sender.id,now-900000);
 for(const l of links){
  const id=randomUUID(),send=l.email&&mailReady();
  sql("INSERT INTO family_events VALUES(?,?,?,?)").run(id,l.id,now,send?"Email pending":"In app");
  void notifyFamily(l.id).catch(()=>console.warn("Push unavailable"));
  if(send)void mail(l.email,"NEXORA family alert",sender.username+" received a high-risk message warning. Check in directly. This is not proof of fraud. Never share a PIN or OTP. Manage alerts in Community → Family alerts.")
   .then(ok=>sql("UPDATE family_events SET delivery=? WHERE id=?").run(ok?"Email accepted":"Email unconfirmed",id))
   .catch(()=>console.warn("Family email status unavailable"));
 }
}
