import assert from "node:assert/strict";
import express from "express";
import {once} from "node:events";
import {voiceRouter,validVoiceWav,VOICE_MODEL,groqVoiceProvider,selectWhisper} from "./voice.js";
import {voiceWav,VOICE_RATE,VOICE_LIMIT} from "../../frontend/src/voiceWav.mjs";

const clip=Buffer.from(voiceWav(Float32Array.from({length:VOICE_RATE},(_,i)=>.3*Math.sin(i*.2))));
assert(validVoiceWav(clip));
assert(!validVoiceWav(Buffer.from(voiceWav(new Float32Array(VOICE_RATE)))));
assert(!validVoiceWav(Buffer.from("not audio")));
const extra=Buffer.concat([clip,Buffer.alloc(2)]);
assert(!validVoiceWav(extra));
const wrong=Buffer.from(clip);wrong.writeUInt32LE(44100,24);
assert(!validVoiceWav(wrong));
assert(!validVoiceWav(clip.subarray(0,43)));
assert.throws(()=>voiceWav(new Float32Array(VOICE_LIMIT+1)));
console.log("PASS: canonical WAV, silence, format and duration checks");

assert.equal(selectWhisper([{id:VOICE_MODEL},{id:"whisper-large-v3"}]),"whisper-large-v3");
assert.equal(selectWhisper([{id:VOICE_MODEL},{id:"whisper-large-v3",active:false}]),VOICE_MODEL);
assert.equal(selectWhisper([{id:"other"}]),undefined);
for(const discovery of [true,false]){
  let listings=0;
  const provider=groqVoiceProvider("mock",{
    models:{list:async()=>{listings++;if(!discovery)throw Error();return {data:[{id:"whisper-large-v3"}]};}},
    audio:{transcriptions:{create:async({model})=>({text:model})}}
  });
  for(let i=0;i<2;i++){
    const output=await provider(clip,new AbortController().signal);
    assert.equal(output.model,discovery?"whisper-large-v3":VOICE_MODEL);
    assert.equal(output.text,output.model);
  }
  assert.equal(listings,1);
}
console.log("PASS: automatic speech model selection, caching and discovery fallback");
let calls=0,mode="success",time=0,release;
const mock=async (audio,signal)=>{
  calls++;assert.deepEqual(audio,clip);assert(signal instanceof AbortSignal);
  if(mode==="error")throw Error("PRIVATE upstream response");
  if(mode==="invalid")return {text:"invalid"};
  if(mode==="timeout")return new Promise((_,reject)=>signal.addEventListener("abort",()=>reject(Error("timeout")),{once:true}));
  if(mode==="concurrent")return new Promise(resolve=>{release=()=>resolve({text:"Synthetic transcript.",model:VOICE_MODEL});});
  return {text:"Synthetic transcript.",model:VOICE_MODEL};
};
function setup(){
  const app=express();
  app.use("/api",express.json({limit:"32kb"}));
  app.use("/api/scan/voice",voiceRouter({enabled:true,provider:mock,now:()=>time,deadlineMs:1000}));
  app.use("/disabled",voiceRouter({enabled:false,provider:mock}));
  return app.listen(0,"127.0.0.1");
}
const server=setup();if(!server.listening)await once(server,"listening");
const base="http://127.0.0.1:"+server.address().port;
const route="/api/scan/voice";
async function request({body=clip,consent=true,type="audio/wav",path=route}={}){
  return fetch(base+path,{method:"POST",headers:{"Content-Type":type,...(consent?{"X-Nexora-Voice-Consent":"1"}:{})},body});
}
try {
  assert.equal((await request({consent:false})).status,400);
  assert.equal((await request({type:"application/octet-stream"})).status,415);
  assert.equal((await request({body:Buffer.from("bad")})).status,400);
  assert.equal((await request({body:Buffer.alloc(2_000_000)})).status,413);
  assert.equal((await request({path:"/disabled"})).status,503);
  assert.equal(calls,0);
  console.log("PASS: explicit consent, rollout gate and upload rejection");

  const result=await request();assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{text:"Synthetic transcript.",model:VOICE_MODEL});
  assert.equal(calls,1);
  mode="invalid";assert.equal((await request()).status,502);
  mode="error";const failed=await request();assert.equal(failed.status,503);
  assert(!JSON.stringify(await failed.json()).includes("PRIVATE"));
  mode="timeout";assert.equal((await request()).status,504);
  console.log("PASS: response validation, timeout and outage handling");

  mode="concurrent";
  const first=request();
  while(!release)await new Promise(r=>setTimeout(r,5));
  assert.equal((await request()).status,429);
  release();assert.equal((await first).status,200);
  assert.equal(calls,5);
  assert.equal((await request()).status,429);
  assert.equal(calls,5);
  mode="success";time=60_001;
  assert.equal((await request()).status,200);
  assert.equal(calls,6);
  console.log("PASS: concurrency and usage limits");
} finally {
  server.closeAllConnections();
  server.close();
}
console.log("ALL VOICE CHECKS PASSED (no external transmission)");
