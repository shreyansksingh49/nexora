import {jsPDF} from "jspdf";
export function saveUrlPdf(info,risk,showPath){
 const doc=new jsPDF({unit:"mm",format:"a4"});
 doc.setProperties({title:"NEXORA | URL analysis report",author:"NEXORA",creator:"NEXORA"});
 const ink=[22,34,42],mute=[74,93,106],silver=[200,216,224];
 const color=({high:[163,49,42],medium:[139,80,8],low:[18,103,81]})[risk.color]||ink;
 let y;
 function header(){
  doc.setFillColor(...ink).rect(0,0,210,26,"F");
  doc.setTextColor(...silver).setFont("helvetica","bold").setFontSize(16).text("NEXORA",16,16);
  doc.setFontSize(10).text("URL ANALYSIS   /   PROTOTYPE",194,16,{align:"right"});
  y=36;
 }
 function reserve(h){if(y+h>274){doc.addPage();header()}}
 function line(text,size=10,shade=ink,bold=false){
  const style=bold?"bold":"normal";
  doc.setFont("helvetica",style).setFontSize(size);
  for(const part of doc.splitTextToSize(String(text),177)){
   reserve(7);doc.setTextColor(...shade).setFont("helvetica",style).setFontSize(size).text(part,16,y);y+=size*.43;
  }
  y+=1.6;
 }
 function section(name){
  reserve(20);y+=3;doc.setDrawColor(...silver).line(16,y-4,194,y-4);y+=2;line(name,12,ink,true);
 }
 header();line("Scanned   /   "+info.scanned,9,mute);
 line(risk.text,21,color,true);line(info.advice,11);
 section("Link destination");
 for(const [label,v] of info.rows)line(label+"   /   "+v);
 if(showPath&&info.path)line("Path   /   "+info.path);
 line("Credentials, query parameters and fragments omitted.",9,mute);
 section("Threat intelligence");line(info.label,11,info.match?color:ink,true);
 line(info.detail);
 for(const [label,v] of info.feed)line(label+"   /   "+v,10,mute);
 section("Warning signs ("+info.flags.length+")");
 if(!info.flags.length)line("No warning signs found by the URL rules.");
 info.flags.forEach((v,i)=>line((i+1)+".  "+v));
 section("Scope and limitations");
 line("The page was not opened and redirects were not followed. This automated assessment cannot verify that a link is safe or confirm fraud.",10,mute);
 const total=doc.getNumberOfPages();
 for(let p=1;p<=total;p++){
  doc.setPage(p);doc.setDrawColor(...silver).line(16,280,194,280);
  doc.setFont("helvetica","normal").setFontSize(9).setTextColor(...mute).text("NEXORA   /   Digital Fraud Prevention",16,287).text(p+" / "+total,194,287,{align:"right"});
 }
 doc.save("NEXORA-URL-"+Date.now()+".pdf");
}
