// Real provider smoke test for the exact supplied synthetic fixture only.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {groqVoiceProvider,validVoiceWav} from "./voice.js";
const wav=readFileSync(process.argv[2]||"");
assert.equal(createHash("sha256").update(wav).digest("hex"),"403ae3bb90b73f15982e1adb95c0f6bb221a7fcc07edd4dcbc6c317b8d250308",
  "Only the supplied synthetic test recording is allowed.");
assert(validVoiceWav(wav));
const key=process.env.GROQ_API_KEY?.trim();
if(!key)throw Error("Set GROQ_API_KEY privately in the current process.");
let transcript,model;
try {({text:transcript,model}=await groqVoiceProvider(key)(wav,AbortSignal.timeout(18000)));}
catch {throw Error("Cloud speech request failed. Check API key, quota or availability.");}
assert(typeof transcript==="string" && /password/i.test(transcript) && /lottery/i.test(transcript),
  "Synthetic speech not recognised reliably.");
console.log("Model:",model);
console.log("Transcript:",transcript);
console.log("LIVE GROQ VOICE TEST PASSED");
