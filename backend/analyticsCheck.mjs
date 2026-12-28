import assert from "node:assert/strict";
import {once} from "node:events";
import {randomUUID} from "node:crypto";
import path from "node:path";
assert(process.env.NX_TEST_DIR===process.cwd() && path.basename(process.cwd()).startsWith(".nx-check-"));
const http=fetch;
globalThis.fetch=async()=>Response.json({verdict:"LOW_RISK",indicators:[],explanation:"Example"});
const {server}=await import("./server.js");
const {default:db}=await import("./db.js");
if(!server.listening)await once(server,"listening");
async function call(route,token,body,status=200){
 const r=await http("http://127.0.0.1:"+server.address().port+"/api/"+route,{method:body?"POST":"GET",
 headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});
 assert.equal(r.status,status,route);return r.json();
}
try{
 const login={username:"tester",password:randomUUID()};
 await call("reputation/register",null,login,201);
 const {token}=await call("reputation/login",null,login);
 const mod="reputation/moderation",vote="reputation/feedback";
 await call(mod,null,null,401);await call(mod,token,null,403);
 await call(vote,null,{answer:"yes"},401);
 await call(vote,token,{answer:"bad"},400);
 await call(vote,token,{answer:"yes"});await call(vote,token,{answer:"no"});
 await call("scan/message",token,{message:" "},400);
 await call("scan/url",token,{url:"https://sbi-kyc.example"});
 await call("scan/message",token,{message:"example"});
 await call("scan/message",null,{message:"example",source:"voice"});
 db.exec("INSERT INTO nx_admins(user_id) SELECT id FROM auth_users");
 const stats=async()=>(await call(mod,token)).usage;
 const s=await stats();
 assert.deepEqual(s,{since:new Date().toISOString().slice(0,10),message:1,voice:1,url:1,high:1,total:3,registered:1,active:1,yes:0,no:1});
 await call(vote,token,{answer:"clear"});assert.equal((await stats()).no,0);
 db.exec("UPDATE nx_activity SET day=date('now','-30 days')");
 assert.equal((await stats()).active,0);
 await call(vote,token,{answer:"yes"});
 db.exec("DELETE FROM auth_users");
 for(const table of ["nx_activity","nx_votes"])assert.equal(db.prepare("SELECT count(*) n FROM "+table).get().n,0);
 console.log("Usage, access, vote replacement, expiry and account deletion passed.");
}finally{server.close();}
