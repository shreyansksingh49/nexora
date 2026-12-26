import {pipeline,env} from "./transformers.min.js";
env.allowRemoteModels=false;
env.allowLocalModels=true;
env.localModelPath=new URL("./",import.meta.url).href;
env.backends.onnx.wasm.wasmPaths=env.localModelPath;
env.backends.onnx.wasm.numThreads=1;
let engine;
self.onmessage=async({data:{pcm,language,model}})=>{
 try{
  if(!engine){
   self.postMessage({status:"Loading speech model…"});
   engine=await pipeline("automatic-speech-recognition",model==="base"?"base":"model",{device:"wasm",dtype:"q8",local_files_only:true});
  }
  self.postMessage({status:"Transcribing on this device…"});
  const output=await engine(pcm,{task:"transcribe",...(language?{language}:{}),chunk_length_s:26,stride_length_s:4,do_sample:false});
  self.postMessage({text:output.text.trim()});
 }catch(err){
  console.error("Voice engine:",err.message);
  self.postMessage({error:"Transcription failed. Check the model files, connection and available memory, or paste the transcript."});
 }
};
