// HaGeZi TIF Mini, https://github.com/hagezi/dns-blocklists (GPL-3.0).
// Download the public list independently. Never send scan inputs to a feed service.
import {isIP} from "node:net";
import {parse} from "tldts";
const source="https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt";
const hour=3600000, maxSize=12*1024*1024;
let snapshot, pending, timer, retryAt=0;
export function parseFeed(text,now=Date.now()){
 const modified=Date.parse(text.match(/^# Last modified: (.+)$/m)?.[1]||"");
 const total=Number(text.match(/^# Number of entries:\s*(\d+)/m)?.[1]);
 if(!text.startsWith("# Title: HaGeZi")||!Number.isFinite(modified)||modified>now+hour||now-modified>72*hour||
    !(total>=10000&&total<=350000)||text.length>maxSize)throw Error("Unexpected or old feed");
 const names=new Set();
 let count=0;
 for(const row of text.split("\n")){
  const s=row.trim().toLowerCase();
  if(!s||s.startsWith("#"))continue;
  count++;
  if(s.length<=253&&s.includes(".")&&/^[a-z0-9.-]+$/.test(s)&&!s.includes(".."))names.add(s);
 }
 if(count!==total||names.size<total*.98)throw Error("Incomplete feed");
 return {names,modified};
}
async function update(){
 const response=await fetch(source,{redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!response.ok||Number(response.headers.get("content-length"))>maxSize)throw Error("Download failed");
 const chunks=[];
 let n=0;
 for await(const chunk of response.body){
  n+=chunk.length;
  if(n>maxSize)throw Error("Oversized feed");
  chunks.push(chunk);
 }
 const data=parseFeed(Buffer.concat(chunks).toString("utf8"));
 if(!snapshot||data.modified>=snapshot.modified)snapshot=data;
 console.log("NEXORA TIF Mini ready:",snapshot.names.size,"domains");
}
export function startReputation(){
 if(!timer)timer=setInterval(startReputation,15*60000).unref();
 if(pending||Date.now()<retryAt)return;
 pending=update().then(()=>{retryAt=Date.now()+8*hour}).catch(()=>{
  retryAt=Date.now()+15*60000;
  console.warn("TIF Mini refresh failed. Retrying in 15 minutes.");
 }).finally(()=>{pending=null});
}
export function rateDomain(result,data=snapshot,now=Date.now()){
 if(result.error||result.reputation==="LOCAL_MATCH")return result;
 const host=result.hostname;
 const detail=(reputation,message)=>({...result,reputation,explanation:result.explanation+" "+message});
 if(isIP(host.replace(/^\[|\]$/g,""))||!host.includes("."))
  return detail("NOT_APPLICABLE","Domain feed does not check IPs or single-label hosts.");
 if(!data)return detail(pending?"UPDATING":"UNAVAILABLE","Threat feed unavailable for this scan. Only local rules applied.");
 if(now-data.modified>48*hour)return detail("STALE","Threat feed out of date. Only local rules applied.");
 const domain=parse(host,{allowPrivateDomains:true}).domain;
 if(!domain)return detail("NOT_APPLICABLE","No registrable domain to check.");
 const meta={source:"HaGeZi TIF Mini",updatedAt:new Date(data.modified).toISOString()};
 let candidate=host;
 while(true){
  if(data.names.has(candidate))return {...result,verdict:"HIGH_RISK",reputation:"FEED_MATCH",feed:meta,
   indicators:[...result.indicators,"Domain listed by HaGeZi TIF Mini: "+candidate],
   explanation:"Avoid opening this link. The domain or its parent appears on a threat list. Verify independently. The page was not visited."};
  if(candidate===domain||!candidate.includes("."))break;
  candidate=candidate.slice(candidate.indexOf(".")+1);
 }
 return {...detail("NO_FEED_MATCH","No HaGeZi TIF Mini match. Unlisted sites can still be harmful."),feed:meta};
}
