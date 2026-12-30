import assert from "node:assert/strict";
import path from "node:path";
import {once} from "node:events";
assert(process.cwd()===process.env.NX_TEST_DIR && path.basename(process.cwd()).startsWith(".nx-check-"));
const http=globalThis.fetch;
let calls=0,reply;
globalThis.fetch=async()=>{calls++;return reply();};
const {server}=await import("./server.js");
if(!server.listening)await once(server,"listening");
const scan=async(token)=>http("http://127.0.0.1:"+server.address().port+"/api/scan/message",{
 method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
 body:JSON.stringify({message:"test message"})
});
try{
 assert.equal((await scan("0".repeat(64))).status,401);
 assert.equal(calls,0);
 console.log("Simulating AI timeout, unreachable service and invalid JSON.");
 reply=()=>{throw new DOMException("timeout","TimeoutError")};
 assert.equal((await scan()).status,504);
 reply=()=>{throw new TypeError("unavailable")};
 const offline=await scan();
 assert.equal(offline.status,503);
 assert.equal((await offline.json()).code,"ENGINE_UNAVAILABLE");
 reply=()=>new Response("html");
 assert.equal((await scan()).status,502);
 reply=()=>Response.json({verdict:"LOW_RISK",explanation:"Test",indicators:[]});
 assert.equal((await scan()).status,200);
 assert.equal(calls,4);
 const {prediction,readiness}=await import("./engine.js");
 const valid={verdict:"HIGH_RISK",indicators:["Pressure"],explanation:"Do not pay",demo:true,
 detection_type:"hybrid",ml_scam_score:65,ml_prediction:"scam",rule_verdict:"HIGH_RISK"};
 for(const patch of [{indicators:[null]},{explanation:" "},{demo:"false"},{ml_scam_score:101},{rule_verdict:5},{ml_prediction:null}]){
   assert.equal(prediction({...valid,...patch}),null);
 }
 assert.deepEqual(prediction({...valid,unknown:"ignored"}),valid);
 reply=()=>Response.json({model_loaded:true,demo:true});
 const root="http://127.0.0.1:"+server.address().port;
 const initial=calls;
 for(const r of await Promise.all([http(root+"/ready"),http(root+"/ready")]))assert.equal(r.status,200);
 assert.equal(calls,initial+1);
 const probe=async()=>{
  let code;
  await readiness("http://127.0.0.1",true)({}, {status(n){code=n;return this},json(d){assert.equal(d.ready,code===200)}});
  return code;
 };
 assert.equal(await probe(),503);
 reply=()=>Response.json({model_loaded:true,demo:false});
 assert.equal(await probe(),200);
 reply=()=>Response.json({model_loaded:false,demo:false});
 assert.equal(await probe(),503);
 reply=()=>{throw Error("offline")};
 assert.equal(await probe(),503);
 assert.equal((await http(root+"/health")).status,200);
 const {secure}=await import("./security.js");
 const express=(await import("express")).default;
 const direct=express();secure(direct);assert.equal(direct.get("trust proxy"),false);
 process.env.NEXORA_PROXY_MODE="loopback";
 const local=express();secure(local);
 const trust=local.get("trust proxy");
 assert(trust("127.0.0.1",0));assert(!trust("127.0.0.1",1));assert(!trust("192.0.2.1",0));
 process.env.NEXORA_PROXY_MODE="unknown";
 assert.throws(()=>secure(express()),/Unsupported/);
 console.log("Prediction schema, readiness and proxy checks passed.");
 console.log("Scanner failure and recovery checks passed.");
}finally{server.close();}
