export function evidence(parent,id,api){
 const wrap=document.createElement("details"),head=document.createElement("summary"),content=document.createElement("div");
 wrap.className="evidence";head.textContent="Review evidence";
 wrap.append(head,content);parent.append(wrap);
 let seq=0;
 wrap.ontoggle=async()=>{
   const n=++seq;
   content.replaceChildren();
   if(!wrap.open)return;
   content.textContent="Loading…";
   try{
     const {details:d}=await api("moderation/"+id+"/evidence");
     if(!wrap.open||!wrap.isConnected||n!==seq)return;
     if(!d){content.textContent="Earlier submission. No incident details were collected.";return}
     const info=document.createElement("p"),description=document.createElement("p");
     info.textContent=d.incident+" · "+(d.amount?"₹"+d.amount:"Amount not provided");
     description.textContent=d.description;
     content.replaceChildren(info,description);
     if(d.image){
       const {w,h,pixels}=d.image,c=document.createElement("canvas");
       c.width=w;c.height=h;c.setAttribute("aria-label","Submitted screenshot");c.setAttribute("role","img");
       const ctx=c.getContext("2d"),im=ctx.createImageData(w,h),data=atob(pixels);
       for(let i=0,j=0;i<im.data.length;i+=4){im.data[i]=data.charCodeAt(j++);im.data[i+1]=data.charCodeAt(j++);im.data[i+2]=data.charCodeAt(j++);im.data[i+3]=255}
       ctx.putImageData(im,0,0);content.append(c);
     }
   }catch(e){content.textContent=e.message}
 };
}
