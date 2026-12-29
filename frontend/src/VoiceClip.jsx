import {useEffect,useRef,useState} from "react";
import "./VoiceClip.css";
import {apiBase} from "./apiBase";
import {voiceWav,VOICE_RATE} from "./voiceWav.mjs";

const maxSeconds=60;
function inspect(file,signal){
 return new Promise((resolve,reject)=>{
  const audio=document.createElement("audio"),url=URL.createObjectURL(file);
  const timeout=setTimeout(()=>finish("Could not read duration. Try WAV or MP3."),12000);
  const abort=()=>finish("Cancelled.");
  function finish(error){
   clearTimeout(timeout);signal.removeEventListener("abort",abort);
   audio.onloadedmetadata=audio.onerror=null;audio.removeAttribute("src");audio.load();URL.revokeObjectURL(url);
   if(error)reject(Error(error));else resolve();
  }
  signal.addEventListener("abort",abort,{once:true});
  audio.preload="metadata";
  audio.onerror=()=>finish("Unsupported recording. Try MP3 or WAV.");
  audio.onloadedmetadata=()=>finish(Number.isFinite(audio.duration)&&audio.duration>0&&audio.duration<=maxSeconds?null:"Choose a clip up to 60 seconds with a readable duration.");
  audio.src=url;
 });
}
export default function VoiceClip({disabled,onUse,hasText}){
 const engine=useRef(null),job=useRef(null),idle=useRef(null),input=useRef(null);
 const [clip,setClip]=useState(null),[lang,setLang]=useState("english");
 const [model,setModel]=useState("base"),[verified,setVerified]=useState(false);
 const [short,setShort]=useState(false),[play,setPlay]=useState("");
 const seconds=useRef(0);
 const [cloudConsent,setCloudConsent]=useState(false);
 useEffect(()=>{
  if(!clip||clip.size>10485760){setPlay("");return}
  const local=URL.createObjectURL(clip);
  setPlay(local);return ()=>URL.revokeObjectURL(local);
 },[clip]);
 const [running,setRunning]=useState(false),[info,setInfo]=useState(""),[draft,setDraft]=useState("");
 function release(){
  clearTimeout(idle.current);engine.current?.terminate();engine.current=null;
 }
 useEffect(()=>{
  function freeIdle(){if(document.hidden && !job.current)release();}
  document.addEventListener("visibilitychange",freeIdle);
  return ()=>document.removeEventListener("visibilitychange",freeIdle);
 },[]);
 function cancel(message="Cancelled."){
  job.current?.abort();job.current=null;release();setRunning(false);setInfo(message);
 }
 useEffect(()=>()=>{
  job.current?.abort();clearTimeout(idle.current);engine.current?.terminate();
 },[]);
 function reset(){
  cancel("");setCloudConsent(false);setDraft("");setClip(null);if(input.current)input.current.value="";
 }
 async function start(cloud=false){
  if(!clip||disabled||job.current||(cloud&&!cloudConsent))return;
  setCloudConsent(false);
  const began=performance.now();
  const controller=new AbortController(),signal=controller.signal;
  job.current=controller;clearTimeout(idle.current);setVerified(false);setShort(false);setRunning(true);setDraft("");setInfo("Reading recording…");
  const timer=setTimeout(()=>cancel("This is taking too long. Use a shorter clip or paste text."),cloud?45000:240000);
  signal.addEventListener("abort",()=>clearTimeout(timer),{once:true});
  function finish(text,err){
   if(signal.aborted||job.current!==controller)return;
   clearTimeout(timer);job.current=null;setRunning(false);
   if(err){release();setInfo(err);return}
   const words=text.trim().split(/\s+/u).filter(Boolean).length;
   setShort(seconds.current>=4 && words<=Math.floor(seconds.current*.65));
   setDraft(text);setInfo(text?("Clip "+seconds.current.toFixed(1)+"s · "+(cloud?"Groq Whisper":lang==="hindi"?"IndicConformer":model==="base"?"Base":"Tiny")+" · Took "+((performance.now()-began)/1000).toFixed(1)+"s. Check against playback and remove sensitive details."):"No clear speech found. Try another recording.");
   if(document.hidden)release();
   else idle.current=setTimeout(release, navigator.deviceMemory<=4 ? 20000 : 90000);
  }
  try{
   if(!clip.size||clip.size>10*1024*1024)throw Error("Choose a nonempty file up to 10 MB.");
   await inspect(clip,signal);if(signal.aborted)return;
   const ctx=new OfflineAudioContext(1,1,VOICE_RATE);
   const audio=await ctx.decodeAudioData(await clip.arrayBuffer());
   if(signal.aborted)return;
   if(audio.duration>maxSeconds||audio.numberOfChannels>2)throw Error("Use a mono or stereo recording up to 60 seconds.");
   seconds.current=audio.duration;
   const pcm=new Float32Array(audio.length);
   for(let ch=0;ch<audio.numberOfChannels;ch++){
    const samples=audio.getChannelData(ch);
    for(let i=0;i<pcm.length;i++)pcm[i]+=samples[i]/audio.numberOfChannels;
   }
   if(!pcm.some(v=>Math.abs(v)>.001))throw Error("No audible signal. Try a clearer recording.");
   if(cloud){
    if(audio.sampleRate!==VOICE_RATE)throw Error("Unable to prepare the clip. Try another recording.");
    release();
    setInfo("Transcribing with Groq…");
    const response=await fetch(apiBase+"/api/scan/voice",{
      method:"POST",headers:{"Content-Type":"audio/wav","X-Nexora-Voice-Consent":"1"},
      body:voiceWav(pcm),signal,cache:"no-store",redirect:"error",
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw Error(typeof data?.error==="string"?data.error:"Cloud transcription unavailable. Try the local option or paste the words.");
    if(typeof data?.text!=="string"||data.text.length>5000||data.model!=="whisper-large-v3-turbo")
      throw Error("Unexpected speech result. Try another recording.");
    finish(data.text.trim());
    return;
   }
   setInfo("Starting local transcription…");
   const worker=engine.current??=new Worker(new URL(lang==="hindi"?"voice-v1/hindi.js?v=3":"voice-v1/transcribe.js?v=2",document.baseURI),{type:"module"});
   worker.onerror=()=>finish("","On-device speech engine unavailable. Try optional cloud transcription or paste the words.");
   worker.onmessage=({data})=>{
    if(signal.aborted)return;
    if(data.status)setInfo(data.status);else finish(data.text||"",data.error);
   };
   worker.postMessage({model,language:lang,pcm},[pcm.buffer]);
  }catch(err){finish("",err.name==="Error"?err.message:cloud?"Cloud transcription could not complete. Try again or enter the words manually.":"Cannot decode this clip. Try a shorter MP3 or WAV file.")}
 }
 return <details className="nx-voice" onToggle={e=>{if(!e.currentTarget.open)reset()}}>
  <summary><span aria-hidden="true">▏▎▉▍▏</span> Scan a voice clip <small>Beta</small></summary>
  <p>Only use recordings you have permission to process. On-device transcription keeps audio on this device. First local use loads about 159 MB for Hindi, 102 MB for Base or 66 MB for Tiny. Switching models loads additional files.</p>
  <label>Spoken language<select disabled={running||disabled} value={lang} onChange={e=>{release();setVerified(false);setShort(false);setLang(e.target.value);setCloudConsent(false);setDraft("");setInfo("")}}>
   <option value="english">English</option><option value="hindi">Hindi / Hinglish (experimental)</option>
  </select></label>
  {lang==="hindi"?<p>IndicConformer · Hindi text. Replay and check names, numbers and words like “मत” and “नहीं”. Mixed English may be inaccurate.</p>:<label>Speech model<select disabled={running||disabled} value={model} onChange={e=>{release();setModel(e.target.value);setInfo("Press Transcribe to use this model.");setDraft("");setShort(false);setVerified(false)}}>
   <option value="base">Whisper Base · higher detail</option><option value="model">Whisper Tiny · faster</option>
  </select></label>}
  <label>Audio · 60 sec max · 10 MB<input ref={input} disabled={running||disabled} type="file" accept=".wav,.mp3,.m4a,.ogg,.webm,audio/*" onChange={e=>{setVerified(false);setShort(false);setClip(e.target.files[0]||null);setCloudConsent(false);setDraft("");setInfo("")}}/></label>
  {play&&<audio aria-label="Play original clip" controls preload="metadata" src={play} style={{width:"100%",display:"block",marginBottom:10}}/>}
  {running?<button type="button" onClick={()=>cancel()}>Cancel transcription</button>:<button type="button" disabled={!clip||disabled} onClick={()=>start(false)}>{draft?"Transcribe again on device":"Transcribe on device"}</button>}
  {!running && clip && <div className="nx-voice-cloud">
    <label className="nx-voice-consent"><input type="checkbox" checked={cloudConsent} disabled={disabled}
      onChange={e=>setCloudConsent(e.target.checked)}/><span>Allow this clip's audio to be sent to Groq Whisper for cloud transcription.</span></label>
    <p>Optional faster alternative without downloading speech models. Audio may contain private information and cannot be masked before transcription. Only share recordings you have permission to share. Groq automatically detects the language.</p>
    <button type="button" disabled={!cloudConsent||disabled} onClick={()=>start(true)}>Transcribe with Groq</button>
  </div>}
  <p role="status" aria-live="polite">{info}</p>
  {draft!==""&&<>
  {short&&<p role="alert" style={{color:"#f7c18c"}}>Very few words for this clip. The transcript may be incomplete. Replay the audio, retry or enter the correct words manually.</p>}
  <label>Review transcript<textarea disabled={disabled} value={draft} onChange={e=>{setDraft(e.target.value);setVerified(false)}} /></label>
  <p>Analyse Message sends the text to NEXORA. The scanner checks the words, not the speaker’s identity. Transcription can miss threats or invent words.</p>
  {draft.length>5000&&<p>Trim the transcript to 5,000 characters.</p>}
  <label style={{display:"flex",alignItems:"center",gap:10}}><input type="checkbox" style={{width:20,minHeight:20,flexShrink:0}} checked={verified} onChange={e=>setVerified(e.target.checked)}/>I checked the wording against the audio.</label>
  <button type="button" disabled={!verified||disabled||!draft.trim()||draft.length>5000} onClick={e=>{
   const form=e.currentTarget.form;onUse(draft.trim());e.currentTarget.closest("details").open=false;reset();
   requestAnimationFrame(()=>form?.querySelector('textarea[aria-label="Suspicious message"]')?.focus());
  }}>{hasText?"Replace current message with transcript":"Use transcript in Message Scanner"}</button></>}
  {!running&&clip&&<button type="button" onClick={reset}>Clear clip</button>}
 </details>
}
