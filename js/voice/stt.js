// Speech to text, done on the server so the AI key never reaches the browser.
export async function toBase64(blob){
  const u=new Uint8Array(await blob.arrayBuffer());let s='';
  for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
  return btoa(s);
}
export async function transcribe(AQ,blob){
  const audio=await toBase64(blob);
  if(audio.length>8e6)throw new Error('too long');
  const r=await fetch(AQ.cfg.stt,{method:'POST',headers:{'Content-Type':'application/json',apikey:AQ.cfg.key,Authorization:'Bearer '+AQ.cfg.key},body:JSON.stringify({audio,mime:(blob.type||'audio/webm').slice(0,60)})});
  const j=await r.json();
  if(!j||!j.ok)throw new Error('stt');
  return String(j.text||'');
}
