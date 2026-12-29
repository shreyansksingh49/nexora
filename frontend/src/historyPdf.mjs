const ink=[15,31,48], muted=[79,98,115], sky=[85,201,248];
const levels={
 HIGH_RISK:["High Risk",[168,36,41]],
 MEDIUM_RISK:["Medium Risk",[145,80,5]],
 LOW_RISK:["Low Risk",[7,108,83]],
 UNKNOWN:["Uncertain",muted],
};
const pad=n=>String(n).padStart(2,"0");
const day=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join("-");
const time=d=>[pad(d.getHours()),pad(d.getMinutes()),pad(d.getSeconds())].join(":");
export function drawHistory(doc,rows,kind,risk,now=new Date()){
 if(!rows.length)throw Error("No matching scans");
 doc.setProperties({title:"NEXORA | Scan history",author:"NEXORA",creator:"NEXORA"});
 const pages=Math.ceil(rows.length/17);
 function text(value,x,y,size=10,color=ink,bold=false,align="left"){
  doc.setFont("helvetica",bold?"bold":"normal").setFontSize(size).setTextColor(...color);
  doc.text(String(value),x,y,{align});
 }
 function box(x,y,w,h,color){doc.setFillColor(...color).rect(x,y,w,h,"F")}
 for(let p=0;p<pages;p++){
  if(p)doc.addPage();
  box(0,0,210,25,ink);box(0,25,210,1,sky);
  text("NEXORA",16,16,18,sky,true);
  text("DIGITAL FRAUD PREVENTION",194,15,9,[224,235,247],true,"right");
  text("Scan history",16,41,22,ink,true);
  text("Exported "+day(now)+"   "+time(now)+"   /   Local time",194,41,9,muted,false,"right");
  text((kind==="All"?"All types":kind)+"   /   "+(levels[risk]?.[0]||"All risk levels")+"   /   "+rows.length+" matching scans",16,50,10,muted);
  Object.entries(levels).forEach(([key,[label,color]],i)=>{
   const x=16+i*45;
   box(x,57,43,20,[242,246,249]);
   text(label,x+3,64,9,color,true);
   text(rows.filter(r=>r.verdict===key).length,x+3,73,15,ink,true);
  });
  box(16,83,178,10,ink);
  ["Date","Time","Scan type","Assessment"].forEach((v,i)=>text(v,[20,66,104,147][i],89.6,9,[255,255,255],true));
  rows.slice(p*17,p*17+17).forEach((r,i)=>{
   const y=93+i*10.3;
   if(i%2===0)box(16,y,178,10.3,[245,248,251]);
   const date=new Date(r.timestamp);
   const [label,color]=levels[r.verdict]||levels.UNKNOWN;
   text(day(date),20,y+6.8);text(time(date),66,y+6.8);
   text(r.type==="URL"?"URL":"Message",104,y+6.8);
   text(label,147,y+6.8,10,color,true);
  });
  box(16,275,178,.3,[206,219,230]);
  text("NEXORA   /   This browser only. Original messages and links are excluded.",16,282,9,muted);
  text("Risk ratings are estimates. Verify requests independently.",16,288,9,muted);
  text((p+1)+" / "+pages,194,287,9,ink,true,"right");
 }
 return "NEXORA-Scan-History-"+day(now)+".pdf";
}
export async function exportHistory(rows,kind,risk){
 const {jsPDF}=await import("jspdf");
 const doc=new jsPDF({unit:"mm",format:"a4"});
 const filename=drawHistory(doc,rows,kind,risk);
 await doc.save(filename,{returnPromise:true});
}
