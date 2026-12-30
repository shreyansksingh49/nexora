import fs from "node:fs";
import {fileURLToPath} from "node:url";
import path from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const root=path.dirname(fileURLToPath(import.meta.url));
const dest=path.join(root,"public/voice-v1");
const hashes=fs.readFileSync(path.join(root,"voice-assets.sha256"),"utf8");
for(const line of hashes.trim().split(/\r?\n/)){
 const [digest,name]=line.split(/\s+/);
 if(!/^[a-f0-9]{64}$/.test(digest)||!name||name.includes("..")||!/^([a-z0-9._-]+\/)*[a-z0-9._-]+$/i.test(name))throw Error("Invalid asset manifest");
 const file=path.join(dest,name);
 const valid=f=>fs.existsSync(f)&&createHash("sha256").update(fs.readFileSync(f)).digest("hex")===digest;
 if(valid(file))continue;
 if(fs.existsSync(file))throw Error("Unexpected local file: "+file);
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const url=name==="hi/ort.min.mjs"?"https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0-dev.20250409-89f8206ba4/dist/ort.min.mjs":name.startsWith("hi/")?"https://huggingface.co/daxpatel235/sherpa-onnx-indicconformer-hi-ctc-int8/resolve/main/"+name.slice(3):name.startsWith("base/")?"https://huggingface.co/onnx-community/whisper-base/resolve/main/"+name.slice(5):name.startsWith("model/")?"https://huggingface.co/onnx-community/whisper-tiny/resolve/main/"+name.slice(6):"https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/"+name;
 console.log("Fetching",name);
 const tmp=file+".part-"+process.pid;
 try{
  execFileSync(process.platform==="win32"?"curl.exe":"curl",["--proto","=https","-fsSL","--retry","2","--connect-timeout","25","--max-time","240","-o",tmp,url],{stdio:"inherit"});
  if(!valid(tmp))throw Error("Unexpected download for "+name+". Check upstream version.");
  fs.renameSync(tmp,file);
 }finally{fs.rmSync(tmp,{force:true})}
}
console.log("Verified local speech assets.");
