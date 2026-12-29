import express from "express";

export const VOICE_MODEL = "whisper-large-v3-turbo";
const RATE=16000, MAX_BYTES=44+60*RATE*2;
const MAX_ATTEMPTS_PER_MINUTE=5, MAX_ATTEMPTS_PER_DAY=40;

// Reject noncanonical WAV, extra metadata, excessive clips and silence before any provider call.
export function validVoiceWav(wav) {
  if (!Buffer.isBuffer(wav) || wav.length<=44 || wav.length>MAX_BYTES ||
      (wav.length-44)%2!==0) return false;
  if (wav.toString("ascii",0,4)!=="RIFF" || wav.readUInt32LE(4)!==wav.length-8 ||
      wav.toString("ascii",8,12)!=="WAVE" || wav.toString("ascii",12,16)!=="fmt " ||
      wav.readUInt32LE(16)!==16 || wav.readUInt16LE(20)!==1 ||
      wav.readUInt16LE(22)!==1 || wav.readUInt32LE(24)!==RATE ||
      wav.readUInt32LE(28)!==RATE*2 || wav.readUInt16LE(32)!==2 ||
      wav.readUInt16LE(34)!==16 || wav.toString("ascii",36,40)!=="data" ||
      wav.readUInt32LE(40)!==wav.length-44) return false;
  for (let i=44;i<wav.length;i+=2) if (Math.abs(wav.readInt16LE(i))>32) return true;
  return false;
}

// Prefer multilingual full Whisper. Cache the provider catalogue for five minutes.
// If discovery fails, use the previously tested Turbo model. Never resend audio.
export function selectWhisper(list) {
  const available = new Set(list.filter(m=>m.active!==false).map(m=>m.id));
  return ["whisper-large-v3",VOICE_MODEL].find(id=>available.has(id));
}
export function groqVoiceProvider(apiKey, suppliedClient) {
  let selected, expires=0;
  let client=suppliedClient;
  return async (wav,signal) => {
    if (!client) {
      const {default:Groq}=await import("groq-sdk");
      client=new Groq({apiKey,timeout:18000,maxRetries:0,logLevel:"off"});
    }
    if (Date.now()>=expires) {
      try {
        const list=await client.models.list({signal,timeout:1800,maxRetries:0});
        selected=selectWhisper(list.data);
        expires=Date.now()+300000;
      } catch {
        selected=VOICE_MODEL;
        expires=Date.now()+30000;
      }
    }
    if (!selected || signal.aborted) throw Error("Speech model unavailable");
    // Intentionally auto-detect spoken language for mixed Hindi/English.
    const response=await client.audio.transcriptions.create({
      file:new File([wav],"clip.wav",{type:"audio/wav"}),
      model:selected,
      response_format:"json",
      temperature:0,
    },{signal,timeout:18000,maxRetries:0});
    return {text:response?.text,model:selected};
  };
}

export function voiceRouter({enabled,provider,now=Date.now,deadlineMs=18000}) {
  const router=express.Router();
  const attempts=[];
  let uploads=0, active=0;
  router.post("/",(req,res,next)=>{
    if (!enabled || !provider) return res.status(503).json({error:"Cloud transcription is unavailable. Paste the words manually."});
    if (req.get("X-Nexora-Voice-Consent")!=="1") return res.status(400).json({error:"Explicit consent is required for cloud transcription."});
    if (!req.is("audio/wav")) return res.status(415).json({error:"Audio must be a mono 16 kHz WAV."});
    if (uploads>=2) return res.status(429).json({error:"Speech scanner busy. Try again shortly."});
    uploads++;
    let released=false;
    const release=()=>{if(!released){released=true;uploads--;}};
    res.once("finish",release);res.once("close",release);
    next();
  },express.raw({type:"audio/wav",limit:MAX_BYTES,inflate:false}),async (req,res)=>{
    const wav=req.body;
    if (!validVoiceWav(wav)) return res.status(400).json({error:"Choose a nonempty audible WAV clip up to 60 seconds."});
    const time=now();
    while(attempts.length && attempts[0]<=time-86400000) attempts.shift();
    if (active>=1 || attempts.length>=MAX_ATTEMPTS_PER_DAY ||
        attempts.filter(t=>t>time-60000).length>=MAX_ATTEMPTS_PER_MINUTE)
      return res.status(429).json({error:"Cloud transcription is at its temporary usage limit. Try later or paste the words."});
    active++;attempts.push(time);
    const controller=new AbortController();
    let timer,finished=false;
    const abort=()=>{if(!finished)controller.abort();};
    res.once("close",abort);
    try {
      if(res.destroyed) return;
      const deadline=new Promise((_,reject)=>{
        timer=setTimeout(()=>{controller.abort();reject(Error("Voice deadline"));},deadlineMs);
      });
      const result=await Promise.race([provider(wav,controller.signal),deadline]);
      const {text,model}=result;
      if (!["whisper-large-v3",VOICE_MODEL].includes(model) || typeof text!=="string" || text.length>5000)
        return res.status(502).json({error:"Speech engine returned an invalid transcript. Try a shorter clip or enter the words manually."});
      if (!res.destroyed) res.json({text:text.trim(),model});
    }catch{
      // Provider error bodies and audio are never logged. No automatic retries.
      if (!res.destroyed) res.status(controller.signal.aborted?504:503).json({
        error:"Cloud transcription is temporarily unavailable. Try later or paste the words."
      });
    }finally{
      finished=true;clearTimeout(timer);res.removeListener("close",abort);active--;
    }
  });
  router.use((error,req,res,next)=>{
    if (error.status===413) return res.status(413).json({error:"Audio must be at most 60 seconds."});
    if (error.status===415) return res.status(415).json({error:"Unsupported audio encoding."});
    if (error.status===400) return res.status(400).json({error:"Invalid audio upload."});
    // Do not send stack traces, raw uploads or provider information.
    if(res.headersSent) return next(error);
    res.status(500).json({error:"Speech scanner could not read this recording."});
  });
  return router;
}
