// Records the microphone to a small audio file (works in Chrome, Firefox, Safari, Edge).
const TYPES=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus','audio/ogg'];
export const canRecord=()=>!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&window.MediaRecorder);
export const errMsg=e=>e&&e.name==='NotAllowedError'?'Microphone blocked. Allow it in your browser settings.':e&&e.name==='NotFoundError'?'No microphone found.':'Could not start the microphone.';
export const fmt=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
export async function startRecorder(maxSec,onTick,onAuto,bps=24000){
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1,sampleRate:48000}});
  const mime=TYPES.find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t))||'';
  const rec=new MediaRecorder(stream,Object.assign({audioBitsPerSecond:bps},mime?{mimeType:mime}:{}));
  const chunks=[],t0=Date.now();let done,tick=0;
  const finished=new Promise(r=>{done=r});
  const release=()=>{clearInterval(tick);stream.getTracks().forEach(t=>t.stop())};
  rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  rec.onstop=()=>{release();done({blob:new Blob(chunks,{type:rec.mimeType||mime||'audio/webm'}),ms:Date.now()-t0})};
  const stop=()=>{if(rec.state!=='inactive')rec.stop();return finished};
  tick=setInterval(()=>{const s=(Date.now()-t0)/1000;if(onTick)onTick(s);if(s>=maxSec){stop();if(onAuto)onAuto()}},250);
  rec.start();
  return {stop,cancel(){chunks.length=0;if(rec.state!=='inactive'){rec.onstop=release;rec.stop()}else release()}};
}
