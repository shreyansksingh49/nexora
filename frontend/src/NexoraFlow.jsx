import {useState, useLayoutEffect, useRef} from "react";
import NexoraOrb from "./NexoraOrb";
import "./NexoraFlow.css";

export function Overview() {
  return <section className="nf-about" id="about" aria-labelledby="nf-title">
    <div className="nf-grid">
      <div>
        <p className="nf-label">01 &nbsp; / &nbsp; About NEXORA</p>
        <h2 id="nf-title">A second look<br/>before you <em>pay.</em></h2>
        <p>NEXORA helps you spot warning signs in messages, screenshots and links. Our message scanner combines machine learning with rules that look for tactics like pressure and requests for private information.</p>
        <p>You can also check a UPI ID for reviewed community reports. A low score or an empty report history can still miss a scam.</p>
      </div>
      <div className="nf-advice">
        <p className="nf-label">02 &nbsp; / &nbsp; Safety advisory</p>
        <h3>Receiving money?</h3>
        <p>You never need to enter a UPI PIN to receive money. Check the amount and recipient before approving a request.</p>
        <h3>Account about to be blocked?</h3>
        <p>Close the message. Open your bank’s app yourself or call the number on your card. Keep OTPs and passwords private.</p>
        <h3>Already sent money?</h3>
        <p>Contact your bank immediately. In India, call <a href="tel:1930">1930</a> and report the incident at <a href="https://cybercrime.gov.in/" target="_blank" rel="noreferrer">cybercrime.gov.in ↗︎</a>.</p>
      </div>
    </div>
    <div className="nf-end"><span>Scroll to continue ↓</span><a href="#scanner">Open scanner &nbsp; ↗︎</a></div>
  </section>;
}

export function ScanProgress({pdf=false}) {
  const ref = useRef(null);
  useLayoutEffect(()=>{
    const dialog=ref.current;
    const media=matchMedia("(max-width:768px)");
    function sync(){
      if(pdf || media.matches){
        if(!dialog.open) dialog.showModal();
      } else if(dialog.open) dialog.close();
    }
    sync();
    media.addEventListener("change",sync);
    return ()=>{media.removeEventListener("change",sync);dialog.close()};
  },[pdf]);
  const label=pdf?"Generating your report…":"Scanning…";
  return <dialog className="nf-progress" aria-label={label} ref={ref}>
    <NexoraOrb busy={true}/>
    <div role="status">{label}</div>
  </dialog>
}

export function ReportButton({onClick,disabled,prepare,...props}) {
  const [pending,setPending]=useState(false);
  const lock=useRef(false);
  const [failed,setFailed]=useState(false);
  async function download(event){
    event.preventDefault();
    if(lock.current) return;
    lock.current=true;
    setPending(true);
    try{
      setFailed(false);
      await Promise.all([prepare?.(), new Promise(resolve=>setTimeout(resolve,1500))]);
      await onClick(event);
    } catch(error){
      console.error(error);
      setFailed(true);
    } finally {
      lock.current=false;
      setPending(false);
    }
  }
  return <><button {...props} disabled={pending || disabled} onClick={download}/>
    {failed && <p role="alert">Could not create the PDF. Check your connection and retry.</p>}
    {pending && <ScanProgress pdf/>}</>;
}
