import * as ort from "./hi/ort.min.mjs";
ort.env.wasm.wasmPaths=new URL("./",import.meta.url).href;
ort.env.wasm.numThreads=1;
let session,tokens;
// 16 kHz, 25 ms Hann frames, 10 ms hop, 512-point FFT.
const N=512, win=Float64Array.from({length:400},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/399));
const cos=Float64Array.from({length:N},(_,i)=>Math.cos(2*Math.PI*i/N));
const sin=Float64Array.from({length:N},(_,i)=>-Math.sin(2*Math.PI*i/N));
const rev=Array.from({length:N},(_,i)=>parseInt(i.toString(2).padStart(9,'0').split('').reverse().join(''),2));
function fft(x,y){
 for(let n=2;n<=N;n*=2)for(let i=0;i<N;i+=n)for(let j=0;j<n/2;j++){
  const a=i+j,b=a+n/2,k=j*N/n;
  const u=x[b]*cos[k]-y[b]*sin[k],v=x[b]*sin[k]+y[b]*cos[k];
  x[b]=x[a]-u;y[b]=y[a]-v;x[a]+=u;y[a]+=v;
 }
}
// Slaney mel filters and per-band standardisation
const step=Math.log(6.4)/27;
const hz=Array.from({length:82},(_,i)=>{
 const m=i*(15+Math.log(8)/step)/81;
 return m<15?m*1000/15:1000*Math.exp(step*(m-15));
});
const filters=Array.from({length:80},(_,i)=>{
 const [a,b,c]=hz.slice(i,i+3),weights=[];
 for(let j=0;j<=256;j++){
  const f=j*16000/N;
  if(f>a&&f<c)weights.push([j,2*Math.min((f-a)/(b-a),(c-f)/(c-b))/(c-a)]);
 }
 return weights;
});
function features(pcm){
 const T=Math.floor(pcm.length/160),data=new Float32Array(T*80);
 const x=new Float64Array(N),y=new Float64Array(N);
 for(let t=0;t<T;t++){
  x.fill(0);y.fill(0);
  for(let i=0;i<400;i++){
   let p=Math.abs(t*160+i-200);
   if(p>=pcm.length)p=2*pcm.length-2-p;
   x[rev[i]]=((pcm[p]||0)-.97*(pcm[p-1]||0))*win[i];
  }
  fft(x,y);
  for(let j=0;j<80;j++){
   let e=0;
   for(const [k,w] of filters[j])e+=w*(x[k]**2+y[k]**2);
   data[j*T+t]=Math.log(e+2**-24);
  }
 }
 for(let j=0;j<80;j++){
  const row=data.subarray(j*T,(j+1)*T),mean=row.reduce((s,v)=>s+v,0)/T;
  const sd=Math.sqrt(row.reduce((s,v)=>s+(v-mean)**2,0)/(T-1))+1e-5;
  for(let t=0;t<T;t++)row[t]=(row[t]-mean)/sd;
 }
 return {audio_signal:new ort.Tensor('float32',data,[1,80,T]),length:new ort.Tensor('int64',BigInt64Array.of(BigInt(T)),[1])};
}
self.onmessage=async({data:{pcm}})=>{
 try{
  if(!session){
   self.postMessage({status:"Loading Hindi speech model…"});
   const res=await fetch(new URL("./hi/tokens.txt",import.meta.url));
   if(!res.ok)throw Error("Missing vocabulary");
   tokens=(await res.text()).trim().split(/\r?\n/).map(s=>s.split(" ")[0]);
   session=await ort.InferenceSession.create(new URL("./hi/model.int8.onnx",import.meta.url).href,{executionProviders:["wasm"]});
  }
  self.postMessage({status:"Transcribing Hindi on this device…"});
  const {logprobs:out}=await session.run(features(pcm));
  let text="",last=-1;
  for(let i=0;i<out.data.length;i+=257){
   let k=0;
   for(let j=1;j<257;j++)if(out.data[i+j]>out.data[i+k])k=j;
   if(k!==last&&k!==256)text+=tokens[k];
   last=k;
  }
  self.postMessage({text:text.replaceAll("▁"," ").trim()});
 }catch(e){console.error(e.message);self.postMessage({error:"Hindi transcription unavailable. Try a shorter clip or enter the message manually."})}
};
