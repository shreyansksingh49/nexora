import FamilyPush from "./FamilyPush";
import {useEffect,useState} from "react";
import "./Family.css";
export default function Family({api,token}){
 const [data,set]=useState(null),[busy,lock]=useState(false),[note,say]=useState("");
 useEffect(()=>{
  let live=true;
  api("/family","GET",null,token).then(d=>{if(live)set(d)}).catch(e=>{if(live)say(e.message)});
  return ()=>{live=false};
 },[api,token]);
 async function run(path="",body){
  if(busy)return;
  lock(true);say("");
  try{
   const result=path?await api("/family/"+path,"POST",body,token):null;
   set(await api("/family","GET",null,token));
   say(result?.message||"Updated.");
  }catch(e){say(e.message)}finally{lock(false)}
 }
 function form(path,name,label,button,type="text"){
  return <form onSubmit={e=>{e.preventDefault();run(path,Object.fromEntries(new FormData(e.currentTarget)))}}>
   <input name={name} required type={type} aria-label={label} placeholder={label} autoComplete="off" maxLength={254}/>
   <button disabled={busy}>{button}</button></form>
 }
 function action(id,value,label){
  return <button type="button" disabled={busy} onClick={()=>{
   if(value==="remove"&&!window.confirm("Remove this connection and its alert history for both people?"))return;
   run("change",{id,action:value});
  }}>{label}</button>
 }
 return <section className="nx-family" aria-label="Family alerts">
 <div><h2>Family alerts</h2><button disabled={busy} onClick={()=>run()}>Refresh</button></div>
 <p>Invite up to five trusted NEXORA accounts. Confirm their username with them first. Invitations expire in 72 hours.</p>
 {form("invite","username","NEXORA username","Invite")}
 <p role="status">{note}</p>
 {data&&<>
 <p>After acceptance, the sender can turn on automatic alerts for signed-in high-risk message scans. Contacts see your username and time, never the scanned text. One alert per contact every 15 minutes.</p>
 {data.links.map(l=><div key={l.id}>
 <span><b>{l.username}</b><small>{l.outgoing?"You send":"You receive"} · {!l.accepted?"Pending":l.enabled?"Alerts on":"Paused"}</small></span>
 {!l.outgoing&&!l.accepted? action(l.id,"accept","Accept"):null}
 {l.outgoing&&l.accepted?action(l.id,l.enabled?"pause":"enable",l.enabled?"Pause":"Enable alerts"):null}
 {action(l.id,"remove",l.accepted?"Remove":l.outgoing?"Cancel":"Decline")}
 </div>)}
 <details><summary>Email notifications · {data.email&&data.mailReady?"On":"Off"}</summary>
 <p>{data.mailReady?"Verify your own inbox to receive alerts from accepted connections. NEXORA stores your address privately and uses Resend for email.":"Email provider not configured. Alerts appear here when you refresh."}</p>
 {data.email?<div><span>{data.email}</span><button disabled={busy} onClick={()=>run("unsubscribe",{})}>Remove email</button></div>:data.mailReady&&<>
 {form("code","email","Your email","Send code","email")}
 {form("verify","code","Verification code","Verify")}</>}
 </details>
 <FamilyPush api={api} token={token}/>
 <h3>Recent alerts</h3>
 <p>Last 20 in 30 days. Refresh for updates. A high-risk warning is not proof of fraud.</p>
 {!data.events.length&&<p>No recent alerts.</p>}
 {data.events.map((e,i)=><div key={i}><span>{e.outgoing?"To":"From"} <b>{e.username}</b> · High risk<small>{new Date(e.stamp).toLocaleString()}</small></span>{e.delivery}</div>)}
 </>}
 </section>
}
