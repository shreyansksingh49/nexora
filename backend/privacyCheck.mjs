import assert from "node:assert/strict";
import path from "node:path";
import {once} from "node:events";
import {randomUUID} from "node:crypto";
assert(process.env.NX_TEST_DIR===process.cwd() && path.basename(process.cwd()).startsWith(".nx-check-"));
const {server}=await import("./server.js");
if(!server.listening)await once(server,"listening");
const {default:db}=await import("./db.js");
const password=randomUUID();
async function call(endpoint,token,body,status=200) {
  const r=await fetch("http://127.0.0.1:"+server.address().port+"/api/reputation/"+endpoint,{
    method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":endpoint==="report"?"application/vnd.nexora-report+json":"application/json"},
    body:JSON.stringify(body)
  });
  const data=await r.json();
  assert.equal(r.status,status,endpoint+" "+(data.error||r.status));
  return data;
}
try {
  const login=username=>call("login","",{username,password});
  for(const username of ["alice","bobby"])await call("register","",{username,password},201);
  const a=await login("alice"),b=await login("bobby"),id=a.user.id;
  const second=await login("alice");
  await call("logout-all",second.token,{});
  for(const token of [a.token,second.token]) await call("me",token,undefined,401);
  const {token}=await login("alice");
  const extra=await login("alice");
  const report=async(user,description)=> (await call("report",user.token,{
    description,category:"other",incident:"2025-01-01",upiId:"example@upi"
  },201)).reportId;
  const own=await report(extra,"A private example report"),other=await report(b,"B private report text");
  const sql=s=>db.prepare(s);
  sql("INSERT INTO nx_admins(user_id) VALUES(?)").run(id);
  for(const [rid,user] of [[own,b.user],[other,a.user]]){
    sql("INSERT INTO nx_reviews(report_id,moderator,moderator_id,outcome,reason) VALUES(?,?,?,'rejected','Spam or abuse')").run(rid,user.username,user.id);
  }
  sql("INSERT INTO family_links VALUES('link',?,?,1,1,1)").run(id,b.user.id);
  db.exec("INSERT INTO family_events VALUES('event','link',1,'In app')");
  sql("INSERT INTO family_mail VALUES(?,'me@example.invalid')").run(id);
  sql("INSERT INTO family_codes VALUES(?,'test@example.invalid','secret-code',?)").run(id,Date.now()+60000);
  sql("INSERT INTO family_push VALUES('device',?,'private-endpoint','fake-keys')").run(id);
  const submit=(action,data={},status)=>call("privacy",token,{action,password,...data},status);
  await call("privacy","",{action:"export",password},401);
  await submit("export",{password:randomUUID()},403);
  const copy=await submit("export");
  assert.equal(copy.reports.length,1);
  assert.equal(copy.reports[0].id,own);
  assert.equal(copy.contacts[0].username,"bobby");
  for(const value of [password,"private-endpoint","fake-keys","secret-code","token_hash","password_hash","salt",other])assert(!JSON.stringify(copy).includes(value));
  await submit("evidence",{reportId:other},404);
  assert.equal((await submit("evidence",{reportId:own})).details.description,"A private example report");
  const confirmation="DELETE alice";
  await submit("delete",{confirmation:"DELETE bobby"},400);
  await submit("delete",{confirmation,password:randomUUID()},403);
  console.log("Simulating a database error for rollback verification. One Reputation API error is expected.");
  db.exec("CREATE TRIGGER fail BEFORE DELETE ON auth_users BEGIN SELECT RAISE(ABORT,'rollback test'); END");
  await submit("delete",{confirmation},500);
  assert.equal((await submit("export")).reports.length,1);
  db.exec("DROP TRIGGER fail");
  await submit("delete",{confirmation});
  for(const key of [token,extra.token])await call("me",key,undefined,401);
  await call("me",b.token);
  for(const t of ["nx_admins","family_mail","family_codes","family_push","family_events","family_links"])
    assert.equal(sql("SELECT count(*) n FROM "+t).get().n,0);
  assert.equal(sql("SELECT count(*) n FROM auth_users WHERE id=?").get(id).n,0);
  assert.deepEqual(sql("SELECT report_id FROM nx_evidence").all().map(r=>r.report_id),[other]);
  assert.equal(sql("SELECT moderator FROM nx_reviews WHERE report_id=?").get(other).moderator,"[deleted]");
  assert.equal(sql("PRAGMA foreign_key_check").get(),undefined);
  console.log("Privacy passed: export isolation, logout-all, confirmation, rollback and deletion.");
}finally{server.close();db.close()}
