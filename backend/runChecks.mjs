import fs from "node:fs";
import path from "node:path";
import {randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
const root = import.meta.dirname;
// The retention assertions use rejected evidence created by moderation/check.
for (const suite of [["analyticsCheck.mjs"],["serviceCheck.mjs"],["accountCheck.mjs"],["privacyCheck.mjs"],["storageCheck.mjs"],["urlCheck.mjs"],["urlReputationCheck.mjs"],["moderation/check.mjs","securityCheck.mjs"],["familyCheck.mjs"]]) {
  const tmp = fs.mkdtempSync(path.join(root,suite[0]==="familyCheck.mjs"?".family-check-":".nx-check-"));
  try {
    function copy(dir) {
      for (const item of fs.readdirSync(path.join(root,dir),{withFileTypes:true})) {
        const name = path.join(dir,item.name);
        if (item.isDirectory() && ["moderation",path.join("moderation","web")].includes(name)) {
          fs.mkdirSync(path.join(tmp,name));
          copy(name);
        } else if (item.isFile() && (/^[\w.-]+\.(m?js|css|html)$/.test(item.name) || item.name==="package.json")) {
          fs.copyFileSync(path.join(root,name),path.join(tmp,name));
        }
      }
    }
    copy("");
    const env = {NODE_ENV:"test", NX_TEST_DIR:tmp, NEXORA_HOST:"127.0.0.1", PORT:"0",
      REPORT_FINGERPRINT_SECRET:randomBytes(32).toString("hex"), AI_SERVICE_URL:"http://127.0.0.1:1",
      HOME:tmp,USERPROFILE:tmp,TEMP:tmp,TMP:tmp,TMPDIR:tmp};
    for (const key of ["SystemRoot","WINDIR","PATH","ComSpec","PATHEXT"]) if(process.env[key]) env[key]=process.env[key];
    for(const test of suite){
      console.log("Checking",test);
      execFileSync(process.execPath,[test],{cwd:tmp,env,timeout:120000,stdio:"inherit"});
    }
  } finally {
    fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5});
  }
}
console.log("All ten backend suites passed.");
