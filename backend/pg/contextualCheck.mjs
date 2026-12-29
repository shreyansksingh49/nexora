import assert from "node:assert/strict";
import { MODEL, redact, payload, parseContextual, createContextualScanner } from "./contextual.js";
import { prediction, allowsEngineMode } from "../engine.js";

const sample = "aapki loterry lg gyi hai iss link par click kre and apne paise lele";
const local = verdict => async timeout => {
  assert([4000, 10000].includes(timeout));
  return { verdict, indicators: [], explanation: "Local model result.", demo: true };
};
const low = local("LOW_RISK");
const high = local("HIGH_RISK");
function reply(verdict = "HIGH_RISK", reason = "Unexpected prize and link request.") {
  return {choices:[{finish_reason:"stop",message:{content:JSON.stringify({
    results:[{id:"scan", verdict, reason, score:verdict==="HIGH_RISK"?91:10, signs:verdict==="LOW_RISK"?[]:["Unexpected prize"], action:"Verify independently."}]
  })}}]};
}
let calls = 0;
const cloud = async (body, signal) => {
  calls++;
  assert.equal(body.model, MODEL);
  assert.equal(body.temperature, 0);
  assert.equal(body.response_format.type,"json_object");
  assert(signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(body.messages[1].content).messages[0], {id:"scan",text:sample});
  return reply();
};
const active = createContextualScanner({enabled:true,provider:cloud});
const disabled = createContextualScanner({enabled:false,provider:cloud});
assert.equal((await disabled(sample,true,low)).verdict,"LOW_RISK");
assert.equal((await active(sample,false,low)).verdict,"MEDIUM_RISK");
assert.equal((await active(sample,undefined,high)).verdict,"HIGH_RISK");
assert.equal((await active(sample,"true",low)).detection_type,"local_fallback");
assert.equal(calls,0);
console.log("PASS: Explicit consent and rollout gate");

const result = await active(sample,true,async()=>{throw Error("Local must not override Groq")});
assert.equal(result.verdict,"HIGH_RISK");
assert.equal(result.detection_type,"contextual");
assert.equal(result.demo,true);
assert.equal(result.risk_score,91);
assert.equal(result.next_step,"Verify independently.");
for(const patch of [{score:10},{score:101},{score:"91"},{signs:[]},{action:""},{signs:[null]}]){
 const mock=reply();
 const msg=mock.choices[0].message;
 const doc=JSON.parse(msg.content);
 Object.assign(doc.results[0],patch);
 msg.content=JSON.stringify(doc);
 assert.throws(()=>parseContextual(mock));
}
assert.equal(prediction({...result,risk_score:101}),null);
const limitedResult=await active(sample,false,async()=>({...await low(10000),ml_scam_score:22.5}));
assert.equal(prediction(limitedResult).ml_scam_score,22.5);
assert.deepEqual(prediction(result),result);
assert.equal(calls,1);
const benign = createContextualScanner({enabled:true,provider:async()=>reply("LOW_RISK","Routine notice.")});
assert.equal((await benign(sample,true,high)).verdict,"LOW_RISK");
assert(!allowsEngineMode(result.demo,true,false));
assert(allowsEngineMode(result.demo,true,true));
console.log("PASS: Groq primary, no fabricated score, strict production guard");

const sensitive = "Use https://example.com/reset?id=private123 or www.test.org, mail demo@example.com, UPI alice@bank, code 1234, phone +91 98765 43210, password: NotMyPass, pin: 9876, example.net/path?x=secret, gsk_demoSecret";
const cleaned = redact(sensitive);
for (const secret of ["private123","www.test.org","demo@example.com","alice@bank","1234","98765","43210","NotMyPass","9876","example.net","gsk_demoSecret"])
  assert(!cleaned.includes(secret), "Masking failed");
assert(cleaned.includes("[link]") && cleaned.includes("password: [credential]"));
assert.equal(JSON.parse(payload(sensitive).messages[1].content).messages[0].text,cleaned);
assert(!parseContextual(reply("HIGH_RISK","Contact alice@bank or 1234567890")).explanation.includes("alice@bank"));
console.log("PASS: Basic input and output masking");

for (const bad of [
  {}, {choices:[{finish_reason:"length",message:{content:"{}"}}]},
  {choices:[{finish_reason:"stop",message:{content:"not json"}}]},
  reply("SAFE"), reply("HIGH_RISK","  "), reply("HIGH_RISK","x".repeat(901)),
  {choices:[{finish_reason:"stop",message:{content:'{"results":[{"id":"wrong","verdict":"HIGH_RISK","reason":"bad"}]}'}}]},
]) {
  assert.throws(()=>parseContextual(bad));
  const scan = createContextualScanner({enabled:true,provider:async()=>bad});
  const fallback = await scan(sample,true,low);
  assert.equal(fallback.verdict,"MEDIUM_RISK");
  assert.equal(fallback.detection_type,"local_fallback");
  assert.deepEqual(prediction(fallback),fallback);
}
for (const status of [401,403,429,500]) {
  const scan = createContextualScanner({enabled:true,provider:async()=>{throw Object.assign(Error("PRIVATE"),{status})}});
  const result = await scan(sample,true,high);
  assert.equal(result.verdict,"HIGH_RISK");
  assert(!JSON.stringify(result).includes("PRIVATE"));
}
const missing = createContextualScanner({enabled:true});
assert.equal((await missing(sample,true,low)).detection_type,"local_fallback");
await assert.rejects(()=>missing(sample,true,async()=>{throw Error("Both unavailable")}));
console.log("PASS: Malformed output, missing key, provider failure, local uncertainty");

let time = 0, spent = 0;
const limited = createContextualScanner({enabled:true,now:()=>time,provider:async()=>{spent++;return reply()}});
for(let i=0;i<10;i++) assert.equal((await limited(sample,true,low)).detection_type,"contextual");
assert.equal((await limited(sample,true,low)).detection_type,"local_fallback");
assert.equal(spent,10);
time+=60_001;
assert.equal((await limited(sample,true,low)).detection_type,"contextual");
console.log("PASS: Per-process usage cap");
let release;
const gate = new Promise(resolve=>{release=resolve});
const concurrent=createContextualScanner({enabled:true,provider:()=>gate});
const a=concurrent(sample,true,low), b=concurrent(sample,true,low);
assert.equal((await concurrent(sample,true,low)).detection_type,"local_fallback");
release(reply());
assert((await Promise.all([a,b])).every(r=>r.detection_type==="contextual"));
console.log("PASS: Concurrent request cap");
const timeoutScan = createContextualScanner({enabled:true,provider:(_,signal)=>new Promise((_,reject)=>{
  signal.addEventListener("abort",()=>reject(Error("timeout")),{once:true});
})});
const keepAlive=setInterval(()=>{},1000);
try {
  assert.equal((await timeoutScan(sample,true,low)).verdict,"MEDIUM_RISK");
} finally {
  clearInterval(keepAlive);
}
console.log("PASS: Timeout fallback");
console.log("ALL CONTEXTUAL CHECKS PASSED (mock provider; no external calls)");
