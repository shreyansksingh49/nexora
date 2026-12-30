import {exportHistory} from "./historyPdf.mjs";
import "./NexoraPages.css";
import { useState, useEffect } from "react";

const STORAGE_KEY = "scamshield_history";

const riskLabels = {
  HIGH_RISK: "High Risk",
  MEDIUM_RISK: "Medium Risk",
  LOW_RISK: "Low Risk",
  UNKNOWN: "Uncertain",
};

function readHistory() {
  try {
    const data = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    if (!Array.isArray(data)) return [];

    return data
      .filter(
        (item) =>
          item &&
          typeof item.id === "string" &&
          ["Message", "URL"].includes(item.type) &&
          Object.hasOwn(riskLabels, item.verdict) &&
          Number.isFinite(item.timestamp) &&
          item.timestamp > 0 &&
          item.timestamp <= Date.now()
      )
      .map((item) => ({
        id: item.id,
        type: item.type,
        verdict: item.verdict,
        timestamp: item.timestamp,
      }))
      .slice(0, 50);
  } catch {
    return [];
  }
}

export function useScanHistory() {
  const [history, setHistory] = useState(readHistory);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(history)
      );
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [history]);

  function addScan(type, verdict) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type,
      verdict: Object.hasOwn(riskLabels, verdict)
        ? verdict
        : "UNKNOWN",
      timestamp: Date.now(),
    };

    setHistory((previous) =>
      [entry, ...previous].slice(0, 50)
    );
  }

  function clearHistory() {
    setHistory([]);
  }

  return {
    history,
    addScan,
    clearHistory,
    storageError,
  };
}

export default function ScanHistory({ history, clearHistory, storageError }) {
  const [saving,setSaving]=useState(false);
  const [exportError,setExportError]=useState("");
  async function saveHistory(){
    if(saving||!rows.length)return;
    setSaving(true);setExportError("");
    try{await exportHistory(rows,kind,risk);}
    catch{setExportError("Could not export the PDF. Check your connection and retry.");}
    finally{setSaving(false);}
  }
  const [kind,setKind]=useState("All");
  const [risk,setRisk]=useState("All");
  const counts=Object.keys(riskLabels).map(key=>({
    key, count:history.filter(item=>item.verdict===key).length
  }));
  const rows=history.filter(item=>
    (kind==="All" || item.type===kind) && (risk==="All" || item.verdict===risk)
  );
  function reset(){ setKind("All"); setRisk("All"); }
  return <section id="history" className="nx-history nx-pages" aria-label="Scan history">
    <header className="np-head">
      <div><span className="np-eyebrow">On this device</span>
        <h1>Scan history</h1>
        <p>Your latest 50 scans. Message text and URLs stay out of your history.</p>
      </div>
      <button type="button" className="np-secondary" disabled={saving||!rows.length}
        onClick={saveHistory}>{saving?"Preparing PDF...":"Export PDF ("+rows.length+")"}</button>
      <button type="button" className="np-secondary" disabled={!history.length}
        onClick={()=>{if(window.confirm("Clear all scan history in this browser?")){clearHistory();reset();}}}>
        Clear history
      </button>
    </header>
    {exportError && <p role="alert" className="error">{exportError}</p>}
    {storageError && <p className="error" role="alert">Browser storage unavailable. Scans may disappear on refresh.</p>}
    <div className="np-card np-overview">
      <div className="np-totals">
        {[{key:"All",count:history.length},...counts].map(({key,count})=>
          <button type="button" key={key} data-tone={key} aria-pressed={risk===key}
            onClick={()=>setRisk(risk===key?"All":key)}>
            <span>{riskLabels[key] || "All scans"}</span><b>{count}</b>
          </button>)}
      </div>
      <div className="np-meter" aria-hidden="true">{counts.filter(c=>c.count).map(c=>
        <i key={c.key} data-tone={c.key} style={{flex:c.count}}/>)}</div>
    </div>
    <div className="np-card np-log">
      <header className="np-head">
        <h2 aria-live="polite">{risk==="All"?"Recent scans":riskLabels[risk]} <small>({rows.length})</small></h2>
        <div className="np-switch" role="group" aria-label="Scan type">
          {["All","Message","URL"].map(k=><button type="button" key={k} aria-pressed={kind===k}
            onClick={()=>setKind(k)}>{k==="Message"?"Messages":k}</button>)}
        </div>
      </header>
      {rows.length ? <ul>{rows.map(item=><li key={item.id}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={item.type==="URL"?"M10 14l4-4M13 6l2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-5 1M11 18l-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 5-1":"M3 4h18v13H9l-6 4zM7 9h10M7 13h6"}/>
        </svg>
        <div><strong>{item.type} scan</strong>
          <time>{new Date(item.timestamp).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</time>
        </div>
        <span className="np-badge" data-tone={item.verdict}>{riskLabels[item.verdict]}</span>
      </li>)}</ul>:<div className="np-empty">
        <p>{history.length?"No scans match these filters.":"Your first scan will appear here."}</p>
        {history.length?<button type="button" className="np-secondary" onClick={reset}>Reset filters</button>:<a href="#scanner">Start scanning →</a>}
      </div>}
    </div>
  </section>;
}
