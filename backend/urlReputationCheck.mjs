import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseFeed,rateDomain} from "./urlReputation.js";
import {analyzeURL} from "./urlScanner.js";
const now=Date.now(),data={names:new Set(["listed.example","github.io"]),modified:now};
const check=(s,d=data)=>rateDomain(analyzeURL(s,""),d,now);
assert.equal(check("https://a.listed.example").verdict,"HIGH_RISK");
assert.equal(check("https://unlisted.example").reputation,"NO_FEED_MATCH");
assert.equal(check("https://project.github.io").reputation,"NO_FEED_MATCH");
assert.equal(check("https://paytm-verify.example").verdict,"HIGH_RISK");
assert.equal(check("https://example.org",null).reputation,"UNAVAILABLE");
assert.equal(check("https://example.org",{...data,modified:now-49*3600000}).reputation,"STALE");
assert.equal(check("https://127.0.0.1").reputation,"NOT_APPLICABLE");
assert.equal(rateDomain(analyzeURL("https://a.example","a.example"),data).reputation,"LOCAL_MATCH");
assert.throws(()=>parseFeed("<html>bad feed</html>"));
assert(!JSON.stringify(check("https://listed.example/?token=privateValue")).includes("privateValue"));
if(process.argv[2]){
 const actual=parseFeed(readFileSync(process.argv[2],"utf8"));
 assert.equal(check("https://www.google.com",actual).reputation,"NO_FEED_MATCH");
 assert.equal(check("https://"+[...actual.names].find(v=>v.startsWith("a")&&v.endsWith(".com")),actual).reputation,"FEED_MATCH");
 console.log("Downloaded list parsed and positive / negative match checks passed:",actual.names.size);
}
console.log("Reputation checks passed.");
