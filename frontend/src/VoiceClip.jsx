import {useEffect,useRef,useState} from "react";
import "./VoiceClip.css";
import {apiBase} from "./apiBase";
import {voiceWav,VOICE_RATE} from "./voiceWav.mjs";

const maxSeconds=60;
// File providers sometimes return a generic MIME type or a temporary handle.
async function readRecording(file,signal){
 if(!file)throw Error("No file received. Save the recording to Downloads and choose it in Files.");
 if(file.size>10485760)throw Error("Recording exceeds 10 MB. Choose a smaller clip.");
 if(!file.size)throw Error("Empty or unavailable recording. Save a local copy in Downloads and retry.");
 const bytes=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  const abort=()=>reader.abort();
  reader.onloadend=()=>signal.removeEventListener("abort",abort);
  reader.onload=()=>resolve(reader.result);
  reader.onerror=reader.onabort=()=>reject(Error("Cannot read this file. Save it to Downloads and try again."));
  signal.addEventListener("abort",abort,{once:true});
  reader.readAsArrayBuffer(file);
 });
 if(bytes.byteLength!==file.size)throw Error("Incomplete file. Download it fully and retry.");
 const b=new Uint8Array(bytes,0,Math.min(64,bytes.byteLength));
 const h=String.fromCharCode(...b);
 let type;
 if(h.startsWith("OggS"))type="audio/ogg";
 else if(h.startsWith("RIFF")&&h.slice(8,12)==="WAVE")type="audio/wav";
 else if(h.startsWith("fLaC"))type="audio/flac";
 else if(h.slice(4,8)==="ftyp")type="audio/mp4";
 else if(h.startsWith("ID3")||(b[0]===255&&(b[1]&224)===224))
   type=b[0]===255&&(b[1]&246)===240?"audio/aac":"audio/mpeg";
 else if(h.startsWith("\x1a\x45\xdf\xa3"))type="audio/webm";
 else if(h.startsWith("#!AMR"))type="audio/amr";
 else if(file.type?.startsWith("audio/"))type=file.type;
 else throw Error("Choose an audio recording such as MP3, WAV, OGG or WhatsApp OPUS.");
 return new Blob([bytes],{type});
}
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
  audio.onerror=()=>finish("This browser cannot play that recording. Convert it to MP3 or WAV and retry.");
  audio.onloadedmetadata=()=>finish(Number.isFinite(audio.duration)&&audio.duration>0&&audio.duration<=maxSeconds?null:"Choose a clip up to 60 seconds with a readable duration.");
  audio.src=url;
 });
}
export default function VoiceClip({disabled,onUse,onBusy,onChangeClip,hasText,reviewing}){
 const job=useRef(null),input=useRef(null);
 const [clip,setClip]=useState(null),[play,setPlay]=useState("");
 const [running,setRunning]=useState(false),[info,setInfo]=useState("");
 useEffect(()=>{
  if(!clip)return;
  const url=URL.createObjectURL(clip);
  setPlay(url);
  return ()=>URL.revokeObjectURL(url);
 },[clip]);
 const [name,setName]=useState("");
 useEffect(()=>()=>{
  const active=job.current;
  job.current=null;
  active?.abort();
 },[]);
 async function choose(file){
  if(disabled||job.current)return;
  const controller=new AbortController();
  job.current=controller;
  const signal=controller.signal;
  const timer=setTimeout(()=>controller.abort(),20000);
  setRunning(true);onBusy(true);setInfo("Checking recording on this device…");
  try{
   const copy=await readRecording(file,signal);
   if(signal.aborted)return;
   await inspect(copy,signal);
   if(signal.aborted)return;
   if(hasText && !window.confirm("Replace the current text with a new voice clip?")){
    setInfo("Kept your previous text.");return;
   }
   setPlay("");setClip(copy);setName(file.name||"Voice recording");setInfo("");onChangeClip(true);
  }catch(err){
   if(job.current===controller)setInfo(signal.aborted?"File check timed out. Try a local copy.":err.name==="Error"?err.message:"Save the clip to Downloads and choose it again.");
  }finally{
   clearTimeout(timer);
   if(job.current===controller){job.current=null;setRunning(false);onBusy(false)}
  }
 }
 async function start(){
  if(!clip||disabled||job.current)return;
  const controller=new AbortController(),signal=controller.signal;
  job.current=controller;setRunning(true);onBusy(true);setInfo("Reading recording…");
  const timer=setTimeout(()=>controller.abort(),45000);
  try{
   if(!clip.size||clip.size>10*1024*1024)throw Error("Choose a nonempty file up to 10 MB.");

   const ctx=new OfflineAudioContext(1,1,VOICE_RATE);
   const audio=await ctx.decodeAudioData(await clip.arrayBuffer());
   if(signal.aborted)return;
   if(audio.duration>maxSeconds||audio.numberOfChannels>2)throw Error("Use a mono or stereo recording up to 60 seconds.");

   const pcm=new Float32Array(audio.length);
   for(let ch=0;ch<audio.numberOfChannels;ch++){
    const samples=audio.getChannelData(ch);
    for(let i=0;i<pcm.length;i++)pcm[i]+=samples[i]/audio.numberOfChannels;
   }
   if(!pcm.some(v=>Math.abs(v)>.001))throw Error("No audible signal. Try a clearer recording.");

    if(audio.sampleRate!==VOICE_RATE)throw Error("Unable to prepare the clip. Try another recording.");

    setInfo("Transcribing with Groq…");
    const response=await fetch(apiBase+"/api/scan/voice",{
      method:"POST",headers:{"Content-Type":"audio/wav","X-Nexora-Voice-Consent":"1"},
      body:voiceWav(pcm),signal,cache:"no-store",redirect:"error",
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw Error(typeof data?.error==="string"?data.error:"Cloud transcription unavailable. Try later or type the words.");
    if(typeof data?.text!=="string"||data.text.length>5000||!["whisper-large-v3","whisper-large-v3-turbo"].includes(data.model))
      throw Error("Unexpected speech result. Try another recording.");
    if(signal.aborted)return;
    const text=data.text.trim();
    if(!text)throw Error("No clear speech detected. Try another clip or type the words.");
    onUse(text);
    setInfo(audio.duration>=4 && text.split(/\s+/u).length<=audio.duration*.65
      ?"The transcript may be incomplete. Replay the clip and check for missing words."
      :"Check the transcript below against the recording.");
  }catch(err){
    setInfo(signal.aborted?"Transcription timed out. Try again.":err.name==="Error"?err.message:"Could not process this recording. Check your connection or try a WAV file.");
  }finally{
    clearTimeout(timer);if(job.current===controller){job.current=null;setRunning(false);onBusy(false)}
  }
 }
 return <details className="nx-voice">
  <summary><span aria-hidden="true">▏▎▉▍▏</span> Scan a voice clip</summary>
  <p>Audio · up to 60 seconds and 10 MB. On phones, save the recording to Downloads first and select it using Files.</p>
  <input hidden style={{display:"none"}} ref={input} disabled={running||disabled} type="file"
    aria-label="Voice recording"
    onChange={e=>{const file=e.currentTarget.files?.[0];choose(file);e.currentTarget.value=""}}/>
  <button type="button" disabled={running||disabled}
    onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files?.[0])}}
    onClick={()=>{setInfo("If nothing appears, open this page in Chrome and choose a saved recording from Files.");input.current?.click()}}>
    {clip?"Change recording":"Choose recording"} · or drop audio here
  </button>
  {clip && <p style={{overflowWrap:"anywhere"}}>Selected · {name}</p>}
  {play && <audio aria-label="Play original clip" controls preload="metadata" src={play} style={{width:"100%",display:"block"}}/>}
  {clip && !reviewing && <>
   <p id="voice-notice">Transcribe sends this recording to Groq. Language and model are selected automatically. Only share audio you have permission to send, without sensitive details.</p>
   <button type="button" aria-describedby="voice-notice" disabled={running||disabled} onClick={start}>{running?"Working…":"Transcribe"}</button>
  </>}
  <p role="status" aria-live="polite">{info}</p>
 </details>
}
