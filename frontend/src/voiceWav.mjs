// Canonical mono 16 kHz PCM WAV. No filename or source metadata is included.
export const VOICE_RATE = 16000;
export const VOICE_LIMIT = 60 * VOICE_RATE;
export function voiceWav(pcm) {
  if (!(pcm instanceof Float32Array) || !pcm.length || pcm.length > VOICE_LIMIT)
    throw Error("Choose a readable recording up to 60 seconds.");
  const wav = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(wav);
  const ascii = (offset, text) => [...text].forEach((ch,i)=>view.setUint8(offset+i,ch.charCodeAt(0)));
  ascii(0,"RIFF"); view.setUint32(4,wav.byteLength-8,true); ascii(8,"WAVE");
  ascii(12,"fmt "); view.setUint32(16,16,true); view.setUint16(20,1,true);
  view.setUint16(22,1,true); view.setUint32(24,VOICE_RATE,true);
  view.setUint32(28,VOICE_RATE*2,true); view.setUint16(32,2,true); view.setUint16(34,16,true);
  ascii(36,"data"); view.setUint32(40,pcm.length*2,true);
  for (let i=0;i<pcm.length;i++) {
    const sample=Math.max(-1,Math.min(1,Number.isFinite(pcm[i]) ? pcm[i] : 0));
    view.setInt16(44+i*2,Math.round(sample*(sample<0?32768:32767)),true);
  }
  return wav;
}
