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
 useEffect(()=>()=>job.current?.abort(),[]);
 function choose(file){
  if(job.current)return;
  if(file && hasText && !window.confirm("Replace the current text with a new voice clip?")){
    input.current.value="";
    return;
  }
  setClip(file);setPlay("");setInfo("");onChangeClip(Boolean(file));
  if(!file && input.current)input.current.value="";
 }
 async function start(){
  if(!clip||disabled||job.current)return;
  const controller=new AbortController(),signal=controller.signal;
  job.current=controller;setRunning(true);onBusy(true);setInfo("Reading recording…");
  const timer=setTimeout(()=>controller.abort(),45000);
  try{
   if(!clip.size||clip.size>10*1024*1024)throw Error("Choose a nonempty file up to 10 MB.");
   await inspect(clip,signal);if(signal.aborted)return;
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
    clearTimeout(timer);job.current=null;setRunning(false);onBusy(false);
  }
 }
 return <details className="nx-voice">
  <summary><span aria-hidden="true">▏▎▉▍▏</span> Scan a voice clip</summary>
  <label>Audio · up to 60 seconds and 10 MB
   <input ref={input} disabled={running||disabled} type="file" accept=".wav,.mp3,.m4a,.ogg,.webm,audio/*"
     onChange={e=>{const file=e.target.files[0];if(file)choose(file)}}/>
  </label>
  {play && <audio aria-label="Play original clip" controls preload="metadata" src={play} style={{width:"100%",display:"block"}}/>}
  {clip && !reviewing && <>
   <p id="voice-notice">Transcribe sends this recording to Groq. Language and model are selected automatically. Only share audio you have permission to send, without sensitive details.</p>
   <button type="button" aria-describedby="voice-notice" disabled={running||disabled} onClick={start}>{running?"Transcribing…":"Transcribe"}</button>
  </>}
  <p role="status" aria-live="polite">{info}</p>
 </details>
}
