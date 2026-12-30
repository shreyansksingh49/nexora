import "dotenv/config";
import cors from "cors";
import express from "express";
import {rateLimit} from "express-rate-limit";

const prod=process.env.NODE_ENV==="production";
const local=["localhost","127.0.0.1","[::1]"];
const defaults=local.flatMap(host=>[5173,4173,5000].map(port=>"http://"+host+":"+port));
const values=process.env.NEXORA_ORIGINS?.split(",").map(s=>s.trim()).filter(Boolean);
if(prod&&!values?.length)throw Error("Set NEXORA_ORIGINS with explicit HTTPS origins before deployment.");
const origins=new Set(values?.length?values:defaults);
for(const item of origins){
 const u=new URL(item);
 if(u.origin!==item || !(u.protocol==="https:" || (!prod&&local.includes(u.hostname)&&u.protocol==="http:")))
   throw Error("NEXORA_ORIGINS must contain exact origins without paths or trailing slashes.");
}
export const host=process.env.NEXORA_HOST||"127.0.0.1";
export const port=Number(process.env.PORT||5000);
function limiter(limit,windowMs=60000,options={}){
 return rateLimit({limit,windowMs,standardHeaders:"draft-7",legacyHeaders:false,
 message:{error:"Too many requests. Please try again later."},...options});
}
export const userReports=limiter(10,3600000,{keyGenerator:req=>req.user.id});
export const userLogins=limiter(8,900000,{
 skipSuccessfulRequests:true,
 keyGenerator:req=>{
  const name=req.body?.username;
  return typeof name==="string"&&/^[a-z0-9_]{3,24}$/i.test(name.trim())?name.trim().toLowerCase():"invalid";
 }
});
export function secure(app){
 // Optional single reverse proxy, bound to the local machine only.
 const proxy=process.env.NEXORA_PROXY_MODE??"direct";
 if(!["direct","loopback"].includes(proxy))throw Error("Unsupported NEXORA_PROXY_MODE");
 if(proxy==="loopback"){
   if(!["127.0.0.1","::1"].includes(host))throw Error("Bind Express to loopback behind the proxy.");
   app.set("trust proxy",(ip,hop)=>hop===0&&["127.0.0.1","::1","::ffff:127.0.0.1"].includes(ip));
 }
 app.disable("x-powered-by");
 app.use((req,res,next)=>{
  res.set({"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY",
    "Referrer-Policy":"no-referrer","Permissions-Policy":"camera=(), microphone=(), geolocation=()",
    "Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"});
  res.vary("Origin");
  const origin=req.get("Origin");
  if(origin&&!origins.has(origin))return res.status(403).json({error:"Origin not allowed."});
  next();
 });
 app.use(cors({origin:[...origins],methods:["GET","POST","OPTIONS"],exposedHeaders:["Retry-After"],allowedHeaders:["Content-Type","Authorization","X-Nexora-Voice-Consent"],maxAge:600}));
 app.use("/api/scan",limiter(30));
 app.use("/api",express.json({limit:"32kb",inflate:false}));
 app.use("/api", (err,req,res,next)=>{
   if(err.status===413)return res.status(413).json({error:"Request too large."});
   if(err.status===415)return res.status(415).json({error:"Unsupported encoding."});
   if(err.status===400)return res.status(400).json({error:"Invalid JSON."});
   next(err);
 });
}
