export function bounded(work, ms, message) {
  let timer;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)});
  return Promise.race([work,deadline]).finally(()=>clearTimeout(timer));
}
export async function loadPixels(blob) {
  const img=new Image(), url=URL.createObjectURL(blob);
  try {
    await bounded(new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(Error("Unreadable image. Save as PNG, JPG or WebP and retry."));
      img.src=url;
    }),15000,"Image took too long. Try a smaller screenshot.");
    if(!img.naturalWidth || !img.naturalHeight || img.naturalWidth*img.naturalHeight>16000000 ||
       Math.max(img.naturalWidth,img.naturalHeight)>10000)throw Error("Crop the screenshot to a smaller area first.");
    return img;
  } finally { URL.revokeObjectURL(url); }
}
export async function readImage(file) {
  if(!file?.size)throw Error("No image received. Save the screenshot in Downloads and select it in Files.");
  if(file.size>5242880)throw Error("Choose a screenshot up to 5 MB.");
  const bytes=await bounded(new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=()=>resolve(r.result);
    r.onerror=r.onabort=()=>reject(Error("Cannot read this file. Save a local copy and try again."));
    r.readAsArrayBuffer(file);
  }),15000,"File unavailable. Save it to Downloads first.");
  if(bytes.byteLength!==file.size)throw Error("Incomplete image. Download the full file first.");
  const h=String.fromCharCode(...new Uint8Array(bytes,0,Math.min(12,bytes.byteLength)));
  const type=h.startsWith("\x89PNG\r\n\x1a\n")?"image/png":
    h.startsWith("\xff\xd8\xff")?"image/jpeg":
    h.startsWith("RIFF")&&h.slice(8)==="WEBP"?"image/webp":"";
  if(!type)throw Error("Choose a PNG, JPG or WebP. For other formats, take a screenshot first.");
  const blob=new Blob([bytes],{type});
  await loadPixels(blob);
  return blob;
}
