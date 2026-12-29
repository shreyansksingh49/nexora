import {useEffect,useState} from "react";
import "./ScanIssue.css";

export default function ScanIssue({error,disabled=false}){
  const [left,setLeft]=useState(error.wait);
  useEffect(()=>{
    if(!error.wait)return;
    const until=Date.now()+1000*error.wait;
    const id=setInterval(()=>{
      const remaining=Math.max(0,Math.ceil((until-Date.now())/1000));
      setLeft(remaining);
      if(!remaining)clearInterval(id);
    },1000);
    return ()=>clearInterval(id);
  },[error]);
  return <div className="ne-issue">
    <div role="alert">
      <strong>Scan incomplete</strong>
      <p>{error.status===401?"Your session expired. Sign in to continue, or scan as a guest without family alerts.":
        error.wait?"Too many requests. Your input is still here.":error.message}</p>
    </div>
    {error.status===401 && <a href="#community">Sign in</a>}
    {(error.retry||error.status===401) && <button type="submit" disabled={disabled||left>0}>
      {left>0?"Retry in "+left+"s":error.status===401?"Scan as guest":"Retry scan"}
    </button>}
  </div>;
}
