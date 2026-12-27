import {useState,useEffect} from "react";
const scope="/nx-alerts/";
const supported=window.isSecureContext&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
export default function FamilyPush({api,token}){
 const [cfg,config]=useState(null),[busy,lock]=useState(false),[note,say]=useState("");
 const post=(action,subscription)=>api("/family/push","POST",{action,subscription},token);
 async function read(){
  const data=await api("/family/push","GET",null,token);
  const reg=await navigator.serviceWorker.getRegistration(scope);
  const sub=reg?.scope===new URL(scope,location.origin).href?await reg.pushManager.getSubscription():null;
  const enabled=sub&&(await post("status",sub)).enabled;
  return {...data,sub,enabled};
 }
 useEffect(()=>{
  let live=true;
  if(supported)read().then(d=>{if(live)config(d)}).catch(e=>{if(live)say(e.message)});
  return ()=>{live=false};
 },[token]);
 async function change(action){
  lock(true);say("");
  try{
   let sub=cfg.sub,created=false;
   if(action==="on"){
    if(await Notification.requestPermission()!=="granted")throw Error("Notifications blocked. Check browser site permissions.");
    const reg=await navigator.serviceWorker.register("/nexora-push.js",{scope});
    for(let n=0;n<80&&reg.active?.state!=="activated";n++)await new Promise(resolve=>setTimeout(resolve,100));
    if(reg.active?.state!=="activated")throw Error("Browser service unavailable. Retry.");
    if(!sub){
     const key=cfg.publicKey.replaceAll("-","+").replaceAll("_","/");
     sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(key),c=>c.charCodeAt(0))});
     created=true;
    }
   }
   let result;
   try{result=await post(action,sub)}catch(e){if(created)await sub.unsubscribe().catch(()=>{});throw e}
   if(action!=="on"&&cfg.enabled)await sub.unsubscribe().catch(()=>{});
   config(await read());say(result.message);
  }catch(e){say(e.message||"Browser push unavailable.")}
  finally{lock(false)}
 }
 return <details><summary>Browser notifications · {cfg?.enabled&&cfg.publicKey?"On":"Off"}</summary>
 <p>Use a personal browser. Generic notifications can appear on the lock screen even after logout. Turn them off here before sharing this device.</p>
 {!supported?<p>Use a supported browser on HTTPS or localhost.</p>:cfg&&<>
 {!cfg.publicKey&&<p>Server push keys are missing.</p>}
 <div><button type="button" disabled={busy||(!cfg.publicKey&&!cfg.enabled)} onClick={()=>change(cfg.enabled?"off":"on")}>{cfg.enabled?"Disable on this browser":"Enable on this browser"}</button>
 {cfg.devices>0&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm("Disable push on every device for this account?"))change("clear")}}>Disable all ({cfg.devices})</button>}</div>
 </>}
 <p role="status">{note}</p></details>
}
