import {useEffect,useRef,useState} from "react";
import "./InstallApp.css";

const standalone=matchMedia("(display-mode: standalone)");
const installed=()=>standalone.matches || navigator.standalone===true;
const ios=/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
let offer=null, added=false;
window.addEventListener("beforeinstallprompt",event=>{
  event.preventDefault();
  offer=event;
});
window.addEventListener("appinstalled",()=>{
  offer=null;
  added=true;
  window.dispatchEvent(new Event("nx-installed"));
});

// Also handle launchers that drop the fragment or save the home URL.
if((installed() || new URLSearchParams(location.search).get("app")==="1") && !location.hash)
  history.replaceState(null,"",location.pathname+location.search+"#scanner");

if(import.meta.env.PROD && isSecureContext && "serviceWorker" in navigator){
  const register=()=>navigator.serviceWorker.register("/nexora-app.js",{scope:"/",updateViaCache:"none"})
    .then(reg=>{
      let checked=Date.now();
      document.addEventListener("visibilitychange",()=>{
        if(!document.hidden && navigator.onLine && Date.now()-checked>=3600000){
          checked=Date.now();
          reg.update().catch(()=>{});
        }
      });
    }).catch(()=>console.warn("Offline instructions unavailable."));
  if(document.readyState==="complete")register();
  else window.addEventListener("load",register,{once:true});
}

export function Connectivity(){
  const [offline,setOffline]=useState(!navigator.onLine);
  useEffect(()=>{
    const sync=()=>setOffline(!navigator.onLine);
    window.addEventListener("online",sync);
    window.addEventListener("offline",sync);
    return ()=>{
      window.removeEventListener("online",sync);
      window.removeEventListener("offline",sync);
    };
  },[]);
  return offline?<div className="ni-offline" role="status">Offline · Reconnect before scanning</div>:null;
}

export default function InstallApp(){
  const [hidden,hide]=useState(()=>added || installed());
  const dialog=useRef(null);
  useEffect(()=>{
    const sync=()=>hide(added || installed());
    standalone.addEventListener("change",sync);
    window.addEventListener("nx-installed",sync);
    return ()=>{
      standalone.removeEventListener("change",sync);
      window.removeEventListener("nx-installed",sync);
    };
  },[]);
  async function install(){
    const prompt=offer;
    if(prompt){
      offer=null;
      try {
        await prompt.prompt();
        if((await prompt.userChoice).outcome==="accepted") hide(true);
        return;
      } catch { /* Fall back to browser instructions. */ }
    }
    dialog.current?.showModal();
  }
  if(hidden)return null;
  return <>
    <button type="button" className="ni-install" onClick={install}>
      <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M10 2v11m-5-5 5 5 5-5M3 12v5h14v-5"/></svg>
      Install NEXORA
    </button>
    <dialog ref={dialog} className="ni-sheet" aria-label="Install NEXORA">
      <img src="/nx-192.png" width="56" height="56" alt=""/>
      <h2>Install NEXORA</h2>
      {!isSecureContext?<p>Open NEXORA over HTTPS to install it.</p>:ios?
        <p>In Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>. Turn on <b>Open as Web App</b> if shown, then tap <b>Add</b>.</p>:
        <p>Open the browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>. On desktop, look for the install icon in the address bar. If unavailable, try Chrome or Edge outside private browsing.</p>}
      <p>Scanning needs an internet connection. Use a personal device, especially for family alerts.</p>
      <button type="button" onClick={()=>dialog.current.close()}>Got it</button>
    </dialog>
  </>;
}
