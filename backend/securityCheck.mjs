import assert from "node:assert/strict";
import path from "node:path";
import {once} from "node:events";
import {randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
import http from "node:http";
assert(process.env.NX_TEST_DIR===process.cwd()&&path.basename(process.cwd()).startsWith(".nx-check-"),"Run via installer in temporary directory only.");
const stub=http.createServer((req,res)=>{res.setHeader("Content-Type","application/json");res.end('{"demo":true,"verdict":"LOW_RISK","indicators":[],"explanation":"Test"}')});
stub.listen(0,"127.0.0.1");await once(stub,"listening");
process.env.AI_SERVICE_URL="http://127.0.0.1:"+stub.address().port;
const {server}=await import("./server.js");
if(!server.listening)await once(server,"listening");
const root="http://127.0.0.1:"+server.address().port;
const {default:db}=await import("./db.js");
const rep="/api/reputation/";
const post=(path,body,token,type="application/json")=>fetch(root+path,{method:"POST",headers:{"Content-Type":type,...token?{Authorization:"Bearer "+token}:{}},body:JSON.stringify(body)});
try{
 for(const port of [4173,5173,5000]){
  const origin="http://localhost:"+port;
  const r=await fetch(root+"/health",{headers:{origin}});
  assert.equal(r.headers.get("access-control-allow-origin"),origin);
  assert(!r.headers.has("x-powered-by"));assert.equal(r.headers.get("x-content-type-options"),"nosniff");
 }
 assert.equal((await fetch(root+"/admin/")).status,200);
 assert.equal((await fetch(root+"/health",{headers:{origin:"https://other.invalid"}})).status,403);
 const creds={username:"session_test",password:randomUUID()};
 assert.equal((await post(rep+"register",creds)).status,201);
 const tokens=[];
 for(let i=0;i<6;i++)tokens.push((await (await post(rep+"login",creds)).json()).token);
 const me=token=>fetch(root+rep+"me",{headers:{Authorization:"Bearer "+token}});
 assert.equal((await me(tokens[0])).status,401);assert.equal((await me(tokens[5])).status,200);
 const upload=await post(rep+"report",{payload:"x".repeat(3400000)},tokens[5],"application/vnd.nexora-report+json");
 assert.equal(upload.status,413);
 assert.equal((await post(rep+"logout-all",{},tokens[5])).status,200);
 assert.equal((await me(tokens[4])).status,401);
 const url="/api/scan/url",msg="/api/scan/message";
 assert.equal((await post(msg,{message:"hello"})).status,200);
 assert.equal((await post(url,{url:"https://example.org"})).status,200);
 for(let i=0;i<28;i++)assert.equal((await post(url,{})).status,400);
 assert.equal((await post(msg,{message:"hello"})).status,429);
 db.exec("UPDATE fraud_reports SET reviewed_at='2000-01-01 00:00:00' WHERE status='rejected'");
 const count=()=>db.prepare("SELECT COUNT(*) AS n FROM nx_evidence").get().n;
 const before=count();
 execFileSync(process.execPath,["retention.mjs","90"]);assert.equal(count(),before);
 execFileSync(process.execPath,["retention.mjs","90","--apply"]);assert.equal(count(),before-1);
 console.log("Security checks passed: CORS, headers, scanner limits, simulated AI, sessions, upload size and retention.");
}finally{server.close();stub.close();db.close()}
