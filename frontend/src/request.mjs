// Never replay a POST. A lost response does not mean a write failed.
export function fault(message,status=0,retry=false,wait=0){
  return Object.assign(new Error(message),{status,retry,wait});
}
function seconds(value){
  if(!value)return 0;
  const n=/^\d+$/.test(value)?Number(value):(Date.parse(value)-Date.now())/1000;
  return Number.isFinite(n)?Math.max(0,Math.ceil(n)):0;
}
export async function jsonRequest(url,options,{kind="",timeout=16000,signed=false}={}){
  const scan=kind==="message"||kind==="url";
  const uncertain=kind==="report"?" Check My reports before submitting again.":
    !scan && options.method==="POST" && kind!=="lookup"?" Check the current status before trying again.":"";
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  try{
    const response=await fetch(url,{...options,signal:controller.signal,cache:"no-store",redirect:"error"});
    const status=response.status;
    const text=await response.text();
    let data;
    try{data=JSON.parse(text);}catch{ /* Handle plain-text proxies and non-JSON errors below. */ }
    if(status===429){
      const wait=seconds(response.headers.get("Retry-After"));
      throw fault("Too many requests. "+(wait?"Try again in "+wait+" seconds.":"Please wait before trying again."),status,true,wait);
    }
    if(status===401 && signed)throw fault("Session expired. Sign in again to continue.",401);
    if(status===408||status===504)throw fault("The request timed out."+uncertain,status,true);
    if(status>=500){
      if(kind==="message" && data?.code==="ENGINE_UNAVAILABLE")
        throw fault("The message scanner is temporarily unavailable. URL checks may still work.",status,true);
      if(kind==="message" && status===502)
        throw fault("The detection engine could not return a reliable result.",status,true);
      if(status===503 && kind.startsWith("account/"))
        throw fault("Email delivery is unavailable. Try again later.",status);
      throw fault("NEXORA is temporarily unavailable."+uncertain,status,true);
    }
    if(!response.ok){
      const detail=data?.error??data?.message;
      throw fault(typeof detail==="string" && detail.length<=240 ? detail :
        status===413?"This upload is too large.":"Check your input and try again.",status);
    }
    if(!data || typeof data!=="object" || Array.isArray(data) || !Object.keys(data).length ||
       (scan && (!["HIGH_RISK","MEDIUM_RISK","LOW_RISK"].includes(data.verdict) ||
         !Array.isArray(data.indicators) || data.indicators.some(i=>typeof i!=="string") ||
         typeof data.explanation!=="string" || !data.explanation.trim() ||
         [data.hostname,data.domain,data.feed?.source,data.rule_verdict].some(v=>v!=null&&typeof v!=="string"))) ||
       (kind==="login" && (!data.token || !data.user?.username))){
      throw fault("Unexpected response. No result could be confirmed."+uncertain,status,true);
    }
    return data;
  }catch(error){
    if(error?.status!==undefined)throw error;
    const msg=controller.signal.aborted?"The request timed out.":
      globalThis.navigator?.onLine===false?"You’re offline. Reconnect and try again.":"Could not reach NEXORA. Check your connection.";
    throw fault(msg+uncertain,0,true);
  }finally{clearTimeout(timer);}
}
