import express from "express";
import {fileURLToPath} from "node:url";
export const dashboard=express.Router();
dashboard.use((req,res,next)=>{
 res.set({"Content-Security-Policy":"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"});
 next();
});
dashboard.use(express.static(fileURLToPath(new URL("./web/",import.meta.url))));
