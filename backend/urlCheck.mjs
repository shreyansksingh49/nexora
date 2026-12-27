import assert from "node:assert/strict";
import {analyzeURL,scanURL} from "./urlScanner.js";
const groups={
 LOW_RISK:["https://www.google.com","https://onlinesbi.sbi/login","https://www.amazon.in/","https://www.hdfcbank.com/kyc","https://example.org/help/otp","https://example.org/guides/bit.ly","https://उदाहरण.भारत/","https://example.org/?next=/about"],
 MEDIUM_RISK:["http://example.org","https://bit.ly/abc","https://192.0.2.1","https://[::1]/","https://example.com:9999","https://example.org/app.apk","https://example.org/?next=https%3A%2F%2Fother.example","https://example.net/?otp=123","https://localhost/"],
 HIGH_RISK:["https://sbi-kyc.example","https://paypal.com.login.example","https://google.com@other.example","https://paytm-verify.example","https://phonepe.example/claim","https://раypal.example/login","https://192.0.2.1/verify","https://sbi-login.github.io","https://paypaI.example/verify"],
 bad:["","javascript:alert(1)","ftp://x.example","https:///fake","https://bad host","https://a..b",null,{}, "https://example.org/"+"a".repeat(2050)]
};
let count=0;
for(const [v,urls] of Object.entries(groups))for(const url of urls){
 const result=analyzeURL(url,"");
 assert.equal(result.error?"bad":result.verdict,v,String(url));count++;
}
assert.equal(analyzeURL("https://bad.example","bad.example").verdict,"HIGH_RISK");
assert.equal(analyzeURL("https://notbad.example","bad.example").verdict,"LOW_RISK");
assert(!JSON.stringify(analyzeURL("https://example.org/?password=privateValue")).includes("privateValue"));
console.log(count+" URL checks plus blocklist and privacy checks passed");
import express from "express";
import {once} from "node:events";
const app=express();
app.use(express.json());
app.post("/api/scan/url",scanURL);
const server=app.listen(0,"127.0.0.1");
await once(server,"listening");
try{
 for(const [url,type,status] of [["https://sbi-kyc.example","application/json",200],["bad","application/json",400],["bad","text/plain",415]]){
  const reply=await fetch("http://127.0.0.1:"+server.address().port+"/api/scan/url",{method:"POST",headers:{"Content-Type":type},body:JSON.stringify({url})});
  assert.equal(reply.status,status);
  if(status===200)assert.equal((await reply.json()).verdict,"HIGH_RISK");
 }
 console.log("Express route tests passed (200, 400, 415).");
}finally{server.close()}
