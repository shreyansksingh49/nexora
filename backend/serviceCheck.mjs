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
 console.log("Scanner failure and recovery checks passed.");
}finally{server.close();}
