const risks=new Set(["HIGH_RISK","MEDIUM_RISK","LOW_RISK"]);
const text=(s,max)=>typeof s==="string"&&s.trim().length>0&&s.length<=max;
const score=n=>Number.isFinite(n)&&n>=0&&n<=100;
export function prediction(d){
 if(!risks.has(d?.verdict)||!text(d.explanation,4096)||!Array.isArray(d.indicators)||
    d.indicators.length>64||!d.indicators.every(s=>text(s,512)))return null;
 const out={verdict:d.verdict,explanation:d.explanation,indicators:d.indicators};
 const checks={
  risk_score:x=>score(x)&&Number.isInteger(x),next_step:x=>text(x,512),
  demo:x=>typeof x==="boolean",rule_verdict:x=>risks.has(x),
  ml_scam_score:score,ml_legitimate_score:score,
  ml_prediction:x=>["scam","legitimate"].includes(x),
  detection_type:x=>text(x,64),runtime:x=>text(x,128)
 };
 for(const [key,valid] of Object.entries(checks)){
  if(!Object.hasOwn(d,key))continue;
  if(!valid(d[key]))return null;
  out[key]=d[key];
 }
 if(out.detection_type==="hybrid"&&(!score(out.ml_scam_score)||!out.ml_prediction||!out.rule_verdict))return null;
 return out;
}
export function allowsEngineMode(demo,production,preview=false){
 return !production || demo===false || (preview && demo===true);
}
export function readiness(origin,production,preview=false){
 let pending,expires=0;
 async function probe(){
  try{
   const r=await fetch(origin+"/",{redirect:"error",signal:AbortSignal.timeout(2500)});
   if(!r.ok){await r.body?.cancel();return false;}
   const d=await r.json();
   return d?.model_loaded===true&&allowsEngineMode(d.demo,production,preview);
  }catch{return false;}
 }
 return async(req,res)=>{
  if(!pending||Date.now()>=expires){
   expires=Date.now()+5000;
   pending=probe();
  }
  const ready=await pending;
  res.status(ready?200:503).json({ready});
 };
}
