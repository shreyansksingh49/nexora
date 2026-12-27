// No Cache Storage. Only the public document gets a network fallback.
// Family notifications use their existing, separate /nx-alerts/ registration.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const request=event.request;
  if(request.method!=="GET" || request.mode!=="navigate") return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin || !["/","/index.html"].includes(url.pathname))return;
  event.respondWith(fetch(request,{cache:"no-store"}).catch(()=>new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#10181d"><title>NEXORA | Offline</title>
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#1f3039,#0c1115 68%);color:#e3edf1;font:17px/1.6 Arial,sans-serif;min-height:100svh;display:grid;place-items:center}main{width:min(90%,465px);padding:32px 16px}b{letter-spacing:.28em;font-weight:500}h1{font-size:clamp(36px,8vw,50px);letter-spacing:-.05em;font-weight:400;line-height:1.05}p{color:#bfced5}a{color:inherit}a.retry{display:inline-block;border:1px solid #95aab4;border-radius:999px;padding:11px 24px;text-decoration:none;margin:12px 0 24px}aside{border-top:1px solid #45555d;font-size:15px;padding-top:16px}
</style></head><body><main><b>NEXORA</b><h1>Connection lost</h1>
<p>Reconnect to scan messages or links. Nothing has been queued for submission.</p>
<a class="retry" href="/?app=1">Try scanner again</a>
<aside>Never share an OTP or UPI PIN. If you’ve lost money in India, contact your bank immediately and call <a href="tel:1930">1930</a>.</aside>
</main></body></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}})));
});
