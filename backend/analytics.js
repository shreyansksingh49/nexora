import db from "./db.js";
import {rateLimit} from "express-rate-limit";
import {atomic} from "./moderation/store.js";

// A single counter row and at most one activity row and one vote per account.
db.exec(`
 CREATE TABLE IF NOT EXISTS nx_totals (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), since TEXT DEFAULT CURRENT_DATE,
 message INTEGER DEFAULT 0, voice INTEGER DEFAULT 0, url INTEGER DEFAULT 0, high INTEGER DEFAULT 0);
 INSERT OR IGNORE INTO nx_totals(singleton) VALUES(1);
 CREATE TABLE IF NOT EXISTS nx_activity (
 uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE, day TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS nx_votes (
 uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 answer TEXT NOT NULL CHECK(answer IN ('yes','no')));
`);
const sql=q=>db.prepare(q);
const prune=()=>sql("DELETE FROM nx_activity WHERE day < date('now','-29 days')").run();
export function countScan(req,result,kind){
 if(!Array.isArray(result.indicators)||result.indicators.some(s=>typeof s!=="string")||
    typeof result.explanation!=="string"||!result.explanation.trim()||
    !["HIGH_RISK","MEDIUM_RISK","LOW_RISK"].includes(result.verdict))return;
 const voice=kind==="message"&&req.body?.source==="voice";
 try{
  atomic(()=>{
   sql("UPDATE nx_totals SET message=message+?, voice=voice+?, url=url+?, high=high+?").run(
    Number(kind==="message"&&!voice),Number(voice),Number(kind==="url"),Number(result.verdict==="HIGH_RISK"));
   if(req.user)sql("INSERT INTO nx_activity VALUES(?,CURRENT_DATE) ON CONFLICT(uid) DO UPDATE SET day=CURRENT_DATE").run(req.user.id);
  });
 }catch{console.warn("Usage counters unavailable");}
}
export function usage(){
 const {since,message,voice,url,high}=sql("SELECT * FROM nx_totals").get();
 const n=q=>sql("SELECT count(*) AS n FROM "+q).get().n;
 return {since,message,voice,url,high,total:message+voice+url,registered:n("auth_users"),
   active:n("nx_activity WHERE day>=date('now','-29 days')"),
   yes:n("nx_votes WHERE answer='yes'"),no:n("nx_votes WHERE answer='no'")};
}
export function feedback(router,auth){
 prune();
 setInterval(()=>{try{prune();}catch{console.warn("Activity cleanup failed");}},3600000).unref();
 router.post("/feedback",auth,rateLimit({limit:12,windowMs:60000,keyGenerator:req=>req.user.id,
 message:{error:"Please wait before updating feedback."}}),(req,res)=>{
  const answer=req.body?.answer;
  if(!["yes","no","clear"].includes(answer))return res.status(400).json({error:"Choose a feedback option."});
  if(answer==="clear")sql("DELETE FROM nx_votes WHERE uid=?").run(req.user.id);
  else sql("INSERT INTO nx_votes VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET answer=excluded.answer").run(req.user.id,answer);
  res.json({success:true});
 });
}
