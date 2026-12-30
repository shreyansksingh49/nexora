import {evidence} from "./panel.js";
const $=id=>document.getElementById(id);
const tabs=[...document.querySelectorAll("nav button")];
const categories={payment_fraud:"Payment fraud",impersonation:"Impersonation",suspicious_request:"Suspicious request",other:"Other"};
const date=s=>new Date(s.replace(" ","T")+"Z").toLocaleString();
let token="",state="pending",page=1,version=0,choice,waiting=false;
const text=(id,value)=>$(id).textContent=value;
async function api(path,body){
 const r=await fetch("/api/reputation/"+path,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body),cache:"no-store"});
 const data=await r.json();
 if(!r.ok){
   if([401,403].includes(r.status) && token)reset();
   throw Error(data.error||"Request failed.");
 }
 return data;
}
function reset(){
 token="";$("totals").replaceChildren();text("period","");$("metrics").open=false;version++;state="pending";page=1;
 $("desk").hidden=$("out").hidden=true;$("login").hidden=false;
 $("confirm").close();$("decision").reset();$("rows").replaceChildren();text("name","");
}
async function logout(){
 const pending=api("logout",{});reset();text("notice","");
 try{await pending}catch{text("notice","Local session cleared. Server sign-out could not be confirmed.")}
}
$("out").onclick=logout;
$("login").onsubmit=async e=>{
 e.preventDefault();
 const f=e.currentTarget,b=f.querySelector("button");
 b.disabled=true;text("notice","");
 try{
   const d=await api("login",{username:f.elements.user.value,password:f.elements.pass.value});
   token=d.token;
   await load();
   f.reset();
 }catch(err){
   if(token)await logout();
   text("notice",err.message);
 }finally{f.elements.pass.value="";b.disabled=false}
};
function add(parent,type,value){
 const el=document.createElement(type);el.textContent=value;parent.append(el);return el;
}
async function load(target=state,num=page){
 const seq=++version;
 const d=await api("moderation?state="+target+"&page="+num);
 if(seq!==version||!token)return;
 state=target;page=d.current;
 $("desk").hidden=$("out").hidden=false;$("login").hidden=true;
 text("name","SIGNED IN · "+d.user);
 const grid=$("totals"),u=d.usage;
 grid.replaceChildren();
 text("period",u?"Scan counts since "+u.since+" UTC":"Usage unavailable");
 if(u)for(const [label,value] of [
  ["Registered accounts",u.registered],["Active · 30 days",u.active],["Successful scans",u.total],["High risk",u.high],
  ["Messages",u.message],["Voice transcripts",u.voice],["URLs",u.url],["Helpful votes",u.yes+" / "+(u.yes+u.no)]
 ]){
   const card=add(grid,"div",label);
   add(card,"strong",value);
 }
 for(const tab of tabs){
   tab.setAttribute("aria-pressed",String(tab.dataset.state===state));
   tab.querySelector("strong").textContent=d.counts[tab.dataset.state];
 }
 text("page",page+" / "+d.pages);$("prev").disabled=page===1;$("next").disabled=page===d.pages;
 const rows=$("rows");rows.replaceChildren();
 if(!d.rows.length)add(rows,"p",state==="pending"?"No reports waiting for review.":"No decisions in this category.");
 for(const row of d.rows){
   const card=add(rows,"article",""),left=add(card,"div","");
   add(left,"small","UPI · "+row.ref+" / CASE "+row.id.slice(0,8));
   add(left,"div",categories[row.category]);
   add(left,"p",date(row.created)+" · "+row.reviewed+" approved for this ID");
   if(!row.own)evidence(left,row.id,api);
   if(state!=="pending"){
     add(left,"p",row.moderator?[row.moderator,row.reason,date(row.decided)].join(" · "):"No audit entry for this earlier decision.");
   }else if(row.own)add(card,"p","Your report · another moderator must decide");
   else{
     const group=add(card,"div","");group.className="actions";
     for(const action of ["rejected","reviewed"]){
       const b=add(group,"button",action==="reviewed"?"Approve":"Reject");
       if(action==="reviewed")b.className="silver";
       b.onclick=()=>open(row,action,d.reasons[action]);
     }
   }
 }
}
function refresh(...args){
 text("notice","");
 load(...args).catch(err=>{text("notice",err.message);if(token)reset()});
}
tabs.forEach(tab=>tab.onclick=()=>refresh(tab.dataset.state,1));
$("prev").onclick=()=>refresh(state,page-1);
$("next").onclick=()=>refresh(state,page+1);
$("reload").onclick=()=>refresh();
function open(row,outcome,reasons){
 choice={id:row.id,outcome};
 const approve=outcome==="reviewed";
 text("issue","");text("ref","UPI · "+row.ref+" / CASE "+row.id.slice(0,8));
 text("title",approve?"Approve report?":"Reject report?");
 $("reason").replaceChildren(new Option("Select a reason",""),...reasons.map(r=>new Option(r,r)));
 $("upi").value="";$("upi").required=approve;
 $("match").hidden=$("caution").hidden=!approve;
 $("confirm").showModal();
}
$("cancel").onclick=()=>$("confirm").close();
$("confirm").oncancel=e=>{if(waiting)e.preventDefault()};
$("confirm").onclose=()=>{$("upi").value=""};
$("decision").onsubmit=async e=>{
 e.preventDefault();if(waiting)return;
 waiting=$("save").disabled=$("cancel").disabled=true;
 const {id,outcome}=choice;
 try{
   await api("moderation/"+id,{outcome,reason:$("reason").value,...(outcome==="reviewed"?{upiId:$("upi").value}:{})});
   $("confirm").close();refresh();
   text("notice",outcome==="reviewed"?"Approved. Community count updated.":"Rejected. Community count unchanged.");
 }catch(err){text($("confirm").open?"issue":"notice",err.message)}
 finally{waiting=$("save").disabled=$("cancel").disabled=false}
};
