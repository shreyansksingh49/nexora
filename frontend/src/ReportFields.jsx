import {useEffect,useState} from "react";
import "./ReportFields.css";

export async function reportFields(form){
 const values=new FormData(form);
 const file=values.get("proof");
 const data={description:values.get("story"),incident:values.get("incident"),amount:values.get("amount")};
 if(!file?.size)return data;
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5242880)throw Error("Select a PNG, JPG or WebP screenshot up to 5 MB.");
 const bitmap=await createImageBitmap(file);
 try{
   const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height),Math.sqrt(800000/(bitmap.width*bitmap.height)));
   const c=document.createElement("canvas");
   const w=c.width=Math.max(1,Math.floor(bitmap.width*ratio)),h=c.height=Math.max(1,Math.floor(bitmap.height*ratio));
   const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);
   const raw=ctx.getImageData(0,0,w,h).data, rgb=new Uint8Array(w*h*3);
   for(let i=0,j=0;i<raw.length;i+=4){rgb[j++]=raw[i];rgb[j++]=raw[i+1];rgb[j++]=raw[i+2]}
   const parts=[];
   for(let i=0;i<rgb.length;i+=12288)parts.push(btoa(String.fromCharCode(...rgb.subarray(i,i+12288))));
   data.image={w,h,pixels:parts.join("")};
 }finally{bitmap.close()}
 return data;
}
export function ReportFields({busy,edited}){
 const [file,setFile]=useState(null);
 const [preview,setPreview]=useState("");
 useEffect(()=>{
   if(!file){setPreview("");return}
   const url=URL.createObjectURL(file);setPreview(url);return ()=>URL.revokeObjectURL(url);
 },[file]);
 return <fieldset disabled={busy} className="rv-fields" onChange={edited}>
  <label>Incident date<input className="community-input" name="incident" type="date" max={new Date(Date.now()+19800000).toISOString().slice(0,10)} required/></label>
  <label>Amount paid in ₹ (optional)<input className="community-input" name="amount" inputMode="decimal" placeholder="Leave blank if unpaid" maxLength={12}/></label>
  <label>What happened?<textarea className="community-input" name="story" minLength={15} maxLength={1200} required placeholder="Describe the request and what happened next. Leave out personal details."/></label>
  <p>Only moderators can read these details. Hide names, UPI IDs, QR codes, phone numbers, bank details, PINs and OTPs before uploading. Images are not automatically redacted.</p>
  <label>Screenshot (optional)<input name="proof" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
    const f=e.target.files[0];const ok=!f||(f.size>0&&f.size<=5242880&&["image/png","image/jpeg","image/webp"].includes(f.type));
    e.target.setCustomValidity(ok?"":"Choose a PNG, JPG or WebP up to 5 MB.");e.target.reportValidity();setFile(ok?f:null);
  }}/></label>
  <p>PNG, JPG or WebP · 5 MB max. Submitted evidence is retained for review.</p>
  {preview&&<><img src={preview} alt="Check your screenshot for private information"/><button type="button" onClick={e=>{e.currentTarget.form.elements.proof.value="";setFile(null);edited()}}>Remove screenshot</button></>}
 </fieldset>
}
export function MyReports({api,token,revision}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(1),[result,setResult]=useState(null),[refresh,reload]=useState(0);
 useEffect(()=>{
   if(!open)return;
   let active=true;setResult(null);
   api("/my-reports?page="+page,"GET",undefined,token).then(d=>{if(active)setResult(d)}).catch(e=>{if(active)setResult({error:e.message})});
   return ()=>{active=false};
 },[api,open,page,token,revision,refresh]);
 return <section className="rv-mine">
 <button type="button" aria-expanded={open} onClick={()=>{setPage(1);setOpen(!open)}}>My reports {open?"−":"+"}</button>
 {open&&<div aria-live="polite">
 <button type="button" onClick={()=>reload(refresh+1)}>Refresh</button>
 {!result?<p>Loading…</p>:result.error?<p>{result.error}</p>:!result.rows.length?<p>No reports submitted.</p>:result.rows.map(r=><article key={r.id}>
 <small>CASE {r.id.slice(0,8)} · {new Date(r.created_at.replace(" ","T")+"Z").toLocaleDateString()}</small>
 <b>{r.category.replaceAll("_"," ")}</b>
 <strong data-state={r.status}>{{reviewed:"Approved",rejected:"Rejected",pending:"Pending review"}[r.status]}</strong>
 {r.reason&&<p>{r.reason}</p>}</article>)}
 {page>1&&<button type="button" onClick={()=>setPage(page-1)}>Previous</button>}
 {result?.more&&<button type="button" onClick={()=>setPage(page+1)}>Next</button>}
 </div>}</section>
}
