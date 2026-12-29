import {useRef, useState} from "react";
import "./Privacy.css";

export function downloadJSON(name, data) {
  const href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const a=document.createElement("a");
  a.href=href;
  a.download="nexora-"+name+".json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}

export function Policies(){
  const dialog=useRef(null);
  const [terms,setTerms]=useState(false);
  function open(value){
    setTerms(value);
    dialog.current.showModal();
    dialog.current.scrollTop=0;
  }
  return <div className="nv-links">
    <button type="button" onClick={()=>open(false)}>Privacy policy</button>
    <button type="button" onClick={()=>open(true)}>Terms of use</button>
    <dialog className="nv-policy" ref={dialog} aria-labelledby="nv-title">
      <header><strong>NEXORA</strong><button type="button" onClick={()=>dialog.current.close()}>Close ×</button></header>
      <h2 id="nv-title">{terms?"Terms of use":"Privacy policy"}</h2>
      {terms ? <>
        <h3>Before you act</h3>
        <p>Use NEXORA as a second opinion. AI and rules can miss fraud or flag legitimate messages. Scores are model outputs. Low risk cannot guarantee safety. Verify requests with the organisation through independently sourced contact details.</p>
        <h3>Responsible use</h3>
        <p>Only submit material you have permission to process. Remove passwords, OTPs, bank details and unrelated personal information. Never use reports to harass people or make knowingly false claims.</p>
        <h3>Community and alerts</h3>
        <p>Reviewed reports affect Community counts and do not prove fraud. Use family alerts with consent. Delivery can fail or arrive late. If money has been lost in India, contact your bank immediately and call 1930.</p>
      </> : <>
        <h3>Scanning</h3>
        <p>Screenshot text recognition runs in your browser. Processing files may download from external providers. Review the text before scanning. Submitted messages go to our backend and AI service. URL checks send the link to our server for rules and domain-list checks without visiting the page.</p>
        <h3>Optional cloud analysis</h3>
        <p>If you select contextual AI for a message, we send its text to Groq for analysis, after basic masking of common identifiers. Masking cannot remove all private information. Review and remove sensitive details yourself. For message analysis, we send neither your account identifier nor the image or audio file. Groq processes the text under its <a href="https://groq.com/privacy-policy/" target="_blank" rel="noreferrer">privacy policy</a>. You can leave the option unchecked to use limited local detection.</p>
        <h3>Optional cloud voice transcription</h3>
        <p>Only if you explicitly consent for a recording and start cloud transcription, we send its audio through our backend to Groq's Whisper service. Spoken personal information cannot be masked before transcription; only upload clips you have permission to share and that contain no sensitive information. We do not store the audio or transcript on our server for this feature. Groq processes the audio under its own privacy policy. Review and edit the transcript before submitting it for scam analysis. Choosing a file alone does not upload it. Pressing Transcribe sends the audio. Confirming the edited transcript and pressing Analyse sends the reviewed text for contextual analysis.</p>
        <h3>Usage and feedback</h3>
        <p>We count completed scans by type and high-risk results, including guest scans. These totals persist after deletion. No message, URL or recording is stored for analytics. To count active accounts we keep the latest signed-in scan date in UTC for about 30 days. Optional feedback stores your latest vote until you clear it or delete your account. Moderators see totals.</p>
        <h3>On this browser</h3>
        <p>History stores up to 50 scan types, times and risk results locally across users of this browser profile. Clear or export it in History. Signing out or deleting your account leaves it in place.</p>
        <h3>Community</h3>
        <p>We store your username, salted password hash, sessions, a keyed fingerprint of each reported UPI ID and report records. Encrypted evidence may include descriptions, dates, amounts and images. Authorised reviewers can inspect it. Closed evidence stays until cleanup or account deletion.</p>
        <h3>Account recovery</h3>
        <p>If you opt in, we store your recovery email separately from family alerts. Our email provider delivers one-time codes. We keep a code digest, destination and attempt count for verification. Codes expire in 10 minutes. Remove your recovery address in Account security.</p>
        <h3>Family alerts</h3>
        <p>We store contact links, alert records, optional email details and browser push subscriptions. High-risk message scans can trigger alerts. Email and push providers process delivery data. Alerts omit scanned text. Alert records older than 30 days are cleared during periodic cleanup.</p>
        <h3>Your choices</h3>
        <p>In Community, open Account &amp; privacy to export data, sign out everywhere or delete your account. Deletion removes your reports and family links from the live database. Decisions you made on other reports remain without your account identifiers. Backups, downloads and delivered notifications may remain.</p>
      </>}
    </dialog>
  </div>;
}

export function AccountPrivacy({api,session,finish,locked,setLocked}){
  const [action,setAction]=useState("");
  const [message,setMessage]=useState("");
  const [reports,setReports]=useState([]);
  const [reportId,setId]=useState("");
  const expected="DELETE "+session.user.username;
  const deleting=action==="delete";
  function choose(value){setAction(value);setMessage("");}
  async function submit(e){
    e.preventDefault();
    if(locked)return;
    const form=e.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    setLocked(true);
    setMessage("Working…");
    try{
      const all=action==="logout";
      const result=await api(all?"/logout-all":"/privacy","POST",all?undefined:{action,...fields,reportId},session.token);
      if(all||deleting){
        if(!result.success) throw Error("Action could not be confirmed.");
        finish(all?"Signed out on all devices.":"Account deleted. Clear local scans separately in History.");
        return;
      }
      if(action==="export"){
        const files=result.reports.filter(r=>r.hasEvidence);
        setReports(files);
        setId(files[0]?.id||"");
      }
      downloadJSON(action==="export"?"account":"evidence-"+reportId,result);
      setAction("");
      setMessage("JSON download requested. Keep this file private.");
    }catch(err){
      if(err.status===401)finish("Session expired. Please sign in again.");
      else setMessage(err.message);
    }finally{form.reset();setLocked(false);}
  }
  return <details className="nv-account" onToggle={e=>{if(!e.currentTarget.open&&!locked){choose("");setReports([]);}}}>
    <summary>Account &amp; privacy</summary>
    {!action ? <>
      <p>Your JSON includes profile, session expiry times, family activity and report summaries. Download available evidence separately after export.</p>
      <button disabled={locked} onClick={()=>choose("export")}>Export account data</button>
      {reports.length>0 && <><select aria-label="Your report" value={reportId} onChange={e=>setId(e.target.value)}>
        {reports.map(r=><option key={r.id} value={r.id}>{r.created_at} · {r.category} · {r.id.slice(0,6)}</option>)}
      </select><button disabled={locked} onClick={()=>choose("evidence")}>Export selected evidence</button></>}
      <button disabled={locked} onClick={()=>choose("logout")}>Sign out on all devices</button>
      <button className="nv-danger" disabled={locked} onClick={()=>choose("delete")}>Delete account</button>
    </> : <form key={action} onSubmit={submit}>
      {deleting && <><p>This permanently removes your live account, reports, evidence, sessions and family links. Community counts may decrease. Local history, backups and delivered alerts may remain.</p>
        <label>Type <b>{expected}</b><input required name="confirmation" autoComplete="off" disabled={locked}/></label></>}
      {action==="logout"?<p>End every login, including this one? Family alert settings stay active.</p>:<label>Current password<input required type="password" name="password" autoComplete="current-password" maxLength={128} disabled={locked}/></label>}
      <button disabled={locked} className={deleting?"nv-danger":""} type="submit">{deleting?"Permanently delete account":action==="logout"?"Confirm sign out":"Download JSON"}</button>
      <button type="button" disabled={locked} onClick={()=>choose("")}>Cancel</button>
    </form>}
    <p role="status">{message}</p>
  </details>;
}
