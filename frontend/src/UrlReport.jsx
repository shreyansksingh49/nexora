import {useState} from "react";
import {ReportButton} from "./NexoraFlow";
import "./UrlReport.css";

const statuses = {
  FEED_MATCH: ["Threat list match","The host or a parent domain appears on the list."],
  NO_FEED_MATCH: ["No feed match","An unlisted domain can still be harmful."],
  LOCAL_MATCH: ["Local blocklist match","The exact host appears on the local blocklist."],
  NO_LOCAL_MATCH: ["No local match","Only the local blocklist was checked."],
  STALE: ["Feed out of date","Only local checks were used. Scan again later."],
  UPDATING: ["Feed updating","Only local checks were used. Retry after the update."],
  UNAVAILABLE: ["Feed unavailable","Only local checks were used. Try again later."],
  NOT_CONFIGURED: ["Feed not configured","No external reputation data was used."],
  NOT_APPLICABLE: ["Not applicable","This destination cannot be checked against the domain feed."]
};
const advice = {
  HIGH_RISK:"Avoid this link. Open the official app yourself to verify the request.",
  MEDIUM_RISK:"Pause before opening. Confirm the destination through a trusted contact.",
  LOW_RISK:"Check the domain before signing in or paying. Low risk does not guarantee safety."
};
function dateLabel(value){
 const ms=value?Date.parse(value):NaN;
 return Number.isFinite(ms)?new Date(ms).toISOString().slice(0,16).replace("T"," ")+" UTC":"Unavailable";
}
function readReport(r){
 let url;
 try{url=new URL(r.scanInput)}catch{ /* Older results may lack the original URL. */ }
 const host=r.hostname||url?.hostname||"Unavailable";
 const [label,detail]=Object.hasOwn(statuses,r.reputation)?statuses[r.reputation]:["Not checked","Reputation information was not returned."];
 const match=["LOCAL_MATCH","FEED_MATCH"].includes(r.reputation);
 const rows=[["Hostname",host]];
 if(r.domain&&r.domain!==host)rows.push(["Registered domain",r.domain]);
 if(url)rows.push(["Protocol",url.protocol.slice(0,-1).toUpperCase()+(url.port?" / port "+url.port:"")]);
 const feed=[];
 if(r.feed?.source)feed.push(["Source",r.feed.source]);
 if(r.feed?.updatedAt)feed.push(["Feed updated",dateLabel(r.feed.updatedAt)]);
 const flags=Array.isArray(r.indicators)?r.indicators.filter(v=>typeof v==="string"&&v.trim()):[];
 return {rows,feed,label,detail,match,flags,advice:advice[r.verdict]||"Verify the destination independently.",
  path:url?.pathname||"",scanned:dateLabel(r.scannedAt)};
}
function Rows({items}){
 return <dl>{items.map(([key,value])=><div key={key}><dt>{key}</dt><dd dir="ltr">{value}</dd></div>)}</dl>
}
export default function UrlReport({result,risk}){
 const info=readReport(result);
 const [showPath,toggle]=useState(false);
 const [error,setError]=useState("");
 async function save(){
  setError("");
  try{
   const {saveUrlPdf}=await import("./urlPdf.js");
   await saveUrlPdf(info,risk,showPath);
  }catch{setError("Could not create the PDF. Please try again.")}
 }
 return <section className="nr-url" aria-label="URL analysis">
  <div className={"risk-card "+risk.color} role="status">
   <div className="nr-caption"><span>URL risk assessment</span><span>Prototype</span></div>
   <h2>{risk.text}</h2><p>{info.advice}</p>
  </div>
  <div className="nr-sheet">
   <h3>Link destination</h3>
   <Rows items={info.rows}/>
   <div className="nr-feed">
    <h3>Threat intelligence</h3>
    <strong className={info.match?"nr-hit":result.reputation==="NO_FEED_MATCH"?"nr-clear":"nr-warn"}>{info.label}</strong>
    <p>{info.detail}</p>
    <Rows items={info.feed}/>
   </div>
  </div>
  <h3>Warning signs ({info.flags.length})</h3>
  {info.flags.length?<ul>{info.flags.map((v,i)=><li key={i}>{v}</li>)}</ul>:<p>No warning signs found by the URL rules.</p>}
  <p className="nr-note">Only the link was analysed. The page was not opened and redirects were not followed.</p>
  <div className="nr-export">
   {info.path&&info.path!=="/"&&<label><input type="checkbox" checked={showPath} onChange={e=>toggle(e.target.checked)}/>Include the URL path in the PDF</label>}
   <p>{showPath?"Paths can contain private information. ":""}The PDF includes the hostname. Credentials, query parameters and fragments are omitted.</p>
   <ReportButton type="button" onClick={save} className="nr-download">Download URL report ↓</ReportButton>
   {error&&<p role="alert">{error}</p>}
  </div>
 </section>
}
