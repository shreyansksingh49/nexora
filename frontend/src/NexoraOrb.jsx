import { useEffect, useRef } from "react";

const angles=Array.from({length:145},(_,j)=>{
  const u=Math.PI*2*j/144;
  return [Math.cos(u),Math.sin(u),3*u,2*u];
});

// Project a rotating, rippled sphere of fine metal filaments into a small canvas.
export function paintOrb(ctx, t, tilt, yaw, busy) {
  const { sin, cos, PI } = Math;
  const tau = PI * 2;
  const ca = cos(tilt), sa = sin(tilt), cb = cos(yaw), sb = sin(yaw);
  ctx.clearRect(-160,-160,320,320);
  ctx.save();
  ctx.strokeStyle = "#adc5d731";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(0,0,134,0,tau);
  ctx.stroke();
  for (let i=0; i<120; i++) {
    const a=i*tau/120, r=i%10 ? 139 : 144;
    ctx.beginPath();
    ctx.moveTo(136*cos(a),136*sin(a));
    ctx.lineTo(r*cos(a),r*sin(a));
    ctx.stroke();
  }
  const wave = busy ? 15 : 9;
  for(let i=1;i<64;i++) {
    const v = i*PI/64, sv = sin(v), cv = cos(v);
    ctx.beginPath();
    for(let j=0;j<angles.length;j++) {
      const a=angles[j];
      const w=a[2]+v*5+t;
      const r=98+wave*sin(w)*sv+4*cos(a[3]-t)*sv;
      const x=r*sv*a[0], y=r*cv+wave*cos(w)*sv, z=r*sv*a[1];
      const X=x*cb+z*sb, Z=z*cb-x*sb;
      const Y=y*ca-Z*sa, depth=Z*ca+y*sa;
      const s=550/(550-depth);
      if(j===0 || depth < -9) ctx.moveTo(X*s,Y*s);
      else ctx.lineTo(X*s,Y*s);
    }
    const light = 0.32+0.52*Math.pow(cos(2.6*v-t*0.3),2);
    ctx.strokeStyle='rgba(198,222,235,'+light+')';
    ctx.lineWidth=1.15;
    ctx.stroke();
  }
  ctx.rotate(t*0.9);
  for(const a of [0,PI]) {
    ctx.beginPath();
    ctx.arc(0,0,134,a,a+0.58);
    ctx.strokeStyle="#c4d9e8";
    ctx.lineWidth=1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(134*cos(a+.58),134*sin(a+.58),2.7,0,tau);
    ctx.fillStyle="#d2e5ed";
    ctx.fill();
  }
  ctx.restore();
}

export default function NexoraOrb({busy}) {
  const ref=useRef(null);
  useEffect(()=>{
    const el=ref.current, ctx=el.getContext("2d");
    if (!ctx) return;
    const mode=new URLSearchParams(location.search).get("motion");
    const media=matchMedia(mode==="off"?"all":mode==="on"?"not all":"(prefers-reduced-motion: reduce)");
    let frame=0, last=0, t=0, x=0,y=0, tx=0,ty=0,visible=false;
    function draw(now) {
      frame=0;
      if(!visible || document.hidden) return;
      if (!last || now-last>=32 || media.matches) {
        t+=last && !media.matches ? Math.min(70,now-last)*(busy ? .005 : .0015) : 0;
        last=now;
        x+=(tx-x)*.12;
        y+=(ty-y)*.12;
        ctx.setTransform(el.width/320,0,0,el.height/320,el.width/2,el.height/2);
        paintOrb(ctx,t,.55+.38*Math.sin(t*.8)+y,.75*t+x,busy);
      }
      if (!media.matches) frame=requestAnimationFrame(draw);
    }
    function resume(){
      cancelAnimationFrame(frame);
      last=0;
      frame=requestAnimationFrame(draw);
    }
    function move(e){
      if(media.matches) return;
      const r=el.getBoundingClientRect();
      tx=(e.clientX-r.left)/r.width-.5;
      ty=(e.clientY-r.top)/r.height-.5;
    }
    function reset(){tx=ty=0;}
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      resume();
    });
    observer.observe(el);
    el.addEventListener("pointermove",move);
    el.addEventListener("pointerleave",reset);
    document.addEventListener("visibilitychange",resume);
    media.addEventListener("change",resume);
    return ()=>{
      observer.disconnect();
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove",move);
      el.removeEventListener("pointerleave",reset);
      document.removeEventListener("visibilitychange",resume);
      media.removeEventListener("change",resume);
    };
  },[busy]);
  return <canvas ref={ref} width="640" height="640" aria-hidden="true" className="nx-orb" />;
}
