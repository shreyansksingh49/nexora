import {randomBytes, createHash, timingSafeEqual} from "node:crypto";
import {rateLimit} from "express-rate-limit";
import db from "./db.js";
import {atomic} from "./moderation/store.js";

const sql=text=>db.prepare(text);
const minutes=60000;
const digest=code=>createHash("sha256").update(code).digest("hex");
const address=value=>typeof value==="string"?value.trim().toLowerCase():"";
const validMail=s=>s.length<=254 && /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]+\.[a-z]{2,63}$/.test(s);
const validPass=s=>typeof s==="string" && s.length>=12 && s.length<=128;
const sender=()=>process.env.RECOVERY_FROM || process.env.FAMILY_FROM;
const ready=()=>Boolean(sender() && process.env.RESEND_API_KEY);
const invalid="Invalid or expired code. Request a new code if needed.";
const expired="Session changed. Please sign in again.";
const fail=(res,status,error)=>res.status(status).json({error});
function active(req) {
  return sql("SELECT 1 FROM auth_sessions WHERE token_hash=? AND user_id=? AND expires_at>?")
    .get(req.sessionHash,req.user.id,Date.now());
}
function limiter(limit, options={}) {
  return rateLimit({windowMs:15*minutes,limit,legacyHeaders:false,standardHeaders:"draft-7",
    message:{error:"Too many attempts. Please try again later."},...options});
}
async function deliver(email,purpose,code) {
  const action=purpose==="verify"?"verify this recovery address":"reset your password";
  try{
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(8000),
      headers:{Authorization:"Bearer "+process.env.RESEND_API_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({from:sender(),to:[email],subject:purpose==="verify"?"Verify your NEXORA recovery email":"NEXORA password reset",
        text:"Your NEXORA code to "+action+":\n\n"+code+"\n\nExpires in 10 minutes. Enter it only in NEXORA. Never share it. If you did not request this, ignore this email."})
    });
    return response.ok;
  }catch{return false;}
}
function issue(uid,purpose,email) {
  const now=Date.now();
  const previous=sql("SELECT issued FROM recovery_codes WHERE uid=? AND purpose=?").get(uid,purpose);
  if(previous && previous.issued>now-minutes)return null;
  const code=randomBytes(16).toString("hex"),hash=digest(code);
  sql("INSERT OR REPLACE INTO recovery_codes VALUES(?,?,?,?,?,?,0)").run(uid,purpose,email,hash,now,now+10*minutes);
  return deliver(email,purpose,code).then(sent=>{
    if(!sent)sql("DELETE FROM recovery_codes WHERE uid=? AND purpose=? AND digest=?").run(uid,purpose,hash);
    return sent;
  });
}
function check(uid,purpose,input) {
  const row=sql("SELECT * FROM recovery_codes WHERE uid=? AND purpose=? AND expires>? AND attempts<5").get(uid,purpose,Date.now());
  if(!row)return null;
  const code=address(input);
  if(!timingSafeEqual(Buffer.from(row.digest,"hex"),Buffer.from(digest(code),"hex"))){
    sql("UPDATE recovery_codes SET attempts=attempts+1 WHERE uid=? AND purpose=?").run(uid,purpose);
    return null;
  }
  return row;
}
function replace(uid,hash,salt){
  sql("UPDATE auth_users SET password_hash=?,salt=? WHERE id=?").run(hash,salt,uid);
  sql("DELETE FROM recovery_codes WHERE uid=?").run(uid);
  sql("DELETE FROM auth_sessions WHERE user_id=?").run(uid);
}
export function accountRoutes(router,auth,hashPassword){
  db.exec(`
    CREATE TABLE IF NOT EXISTS recovery_mail(
      uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,email TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS recovery_codes(
      uid TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),email TEXT NOT NULL,
      digest TEXT NOT NULL,issued INTEGER NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL,
      PRIMARY KEY(uid,purpose));
    CREATE INDEX IF NOT EXISTS recovery_expiry ON recovery_codes(expires);
  `);
  const cleanup=()=>sql("DELETE FROM recovery_codes WHERE expires<=?").run(Date.now());
  cleanup();
  setInterval(cleanup,10*minutes).unref();
  const byUser=limiter(10,{keyGenerator:req=>req.user.id});
  const byAddress=limiter(4,{keyGenerator:req=>digest(address(req.body?.email))});
  const ip=limiter(30);
  async function recheck(req,res,next){
    const pw=req.body?.password;
    const row=sql("SELECT password_hash,salt FROM auth_users WHERE id=?").get(req.user.id);
    if(!validPass(pw)||!timingSafeEqual(await hashPassword(pw,row.salt),Buffer.from(row.password_hash,"hex")))
      return fail(res,403,"Check your current password.");
    if(!active(req))return fail(res,401,expired);
    next();
  }
  router.get("/account",auth,(req,res)=>{
    const mail=sql("SELECT email FROM recovery_mail WHERE uid=?").get(req.user.id)?.email;
    res.json({configured:ready(),email:mail?mail[0]+"***@"+mail.split("@")[1]:null});
  });
  router.post("/account/enrol",auth,ip,byUser,recheck,byAddress,async(req,res)=>{
    const email=address(req.body.email);
    if(!validMail(email))return fail(res,400,"Enter a valid email address.");
    if(!ready())return fail(res,503,"Recovery email delivery is unavailable.");
    const sent=issue(req.user.id,"verify",email);
    if(!sent)return fail(res,429,"Wait one minute before requesting another code.");
    if(!await sent)return fail(res,503,"Email delivery failed. Try again later.");
    res.json({success:true});
  });
  router.post("/account/verify",auth,ip,byUser,recheck,(req,res)=>{
    const id=req.user.id;
    const email=atomic(()=>{
      const row=check(id,"verify",req.body.code);
      if(!row)return null;
      sql("INSERT OR REPLACE INTO recovery_mail VALUES(?,?)").run(id,row.email);
      sql("DELETE FROM recovery_codes WHERE uid=?").run(id);
      return row.email;
    });
    if(!email)return fail(res,400,invalid);
    res.json({success:true});
  });
  router.post("/account/remove",auth,ip,byUser,recheck,(req,res)=>{
    atomic(()=>{
      for(const table of ["recovery_codes","recovery_mail"])sql("DELETE FROM "+table+" WHERE uid=?").run(req.user.id);
    });
    res.json({success:true});
  });
  router.post("/account/password",auth,ip,byUser,recheck,async(req,res)=>{
    const {password,newPassword}=req.body;
    if(!validPass(newPassword)||newPassword===password)return fail(res,400,"Choose a different password of 12–128 characters.");
    const salt=randomBytes(16).toString("hex");
    const hash=(await hashPassword(newPassword,salt)).toString("hex");
    if(!atomic(()=>{if(!active(req))return false;replace(req.user.id,hash,salt);return true;}))
      return fail(res,401,expired);
    res.json({success:true});
  });
  const match=req=>sql("SELECT u.id FROM auth_users u JOIN recovery_mail m ON m.uid=u.id WHERE u.username=? AND m.email=?")
    .get(address(req.body?.username),address(req.body?.email));
  router.post("/account/forgot",ip,byAddress,(req,res)=>{
    if(!ready())return fail(res,503,"Recovery email delivery is unavailable.");
    const user=match(req);
    res.status(202).json({message:"If the username and verified recovery email match, check your inbox. Codes expire in 10 minutes."});
    if(user)issue(user.id,"reset",address(req.body.email))?.catch(()=>console.warn("Recovery delivery unavailable."));
  });
  router.post("/account/reset",ip,limiter(12),async(req,res)=>{
    const {newPassword,code}=req.body??{};
    if(!validPass(newPassword))return fail(res,400,"Use 12–128 characters.");
    const user=match(req);
    const row=user && check(user.id,"reset",code);
    if(!row)return fail(res,400,invalid);
    const salt=randomBytes(16).toString("hex");
    const hash=(await hashPassword(newPassword,salt)).toString("hex");
    // Consume and rotate in one transaction, including after concurrent reset attempts.
    const done=atomic(()=>{
      if(!sql("DELETE FROM recovery_codes WHERE uid=? AND purpose='reset' AND digest=? AND expires>? AND attempts<5")
        .run(user.id,row.digest,Date.now()).changes)return false;
      replace(user.id,hash,salt);
      return true;
    });
    if(!done)return fail(res,400,invalid);
    res.json({success:true});
  });
}
