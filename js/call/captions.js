// Live captions: the browser turns your own voice into text. Each person captions themselves,
// and the words are shared with the call (so everyone sees captions, even without a microphone API).
export function captionsSupported(){return !!(window.SpeechRecognition||window.webkitSpeechRecognition)}
export function createCaptions({onText,onError}){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  let rec=null,want=false,fails=0;
  function build(){
    const r=new SR();r.continuous=true;r.interimResults=true;r.maxAlternatives=1;r.lang=navigator.language||'en-US';
    r.onresult=e=>{
      for(let i=e.resultIndex;i<e.results.length;i++){
        const res=e.results[i],t=String(res[0]&&res[0].transcript||'').trim();
        if(t)onText(t,!!res.isFinal);
      }
      fails=0;
    };
    r.onerror=e=>{
      const code=e&&e.error;
      if(code==='not-allowed'||code==='service-not-allowed'){want=false;onError('blocked')}
      else if(code==='network'){fails++;if(fails>=3){want=false;onError('network')}}
      // 'no-speech' and 'aborted' are normal: it restarts below
    };
    r.onend=()=>{if(want)setTimeout(()=>{if(want)start()},fails?1200:150)};
    return r;
  }
  function start(){
    if(!SR)return false;
    want=true;
    try{rec=build();rec.start()}catch(e){/* already running */}
    return true;
  }
  function stop(){want=false;try{rec&&rec.abort()}catch(e){}rec=null}
  return {start,stop,on:()=>want};
}

// Fallback for browsers with no speech recognition (Firefox, some Safari): record your own mic in short
// pieces, skip the quiet ones, and have the server turn each piece into text. A few seconds behind, but it works.
import {transcribe} from '../voice/stt.js';
const JUNK=/^(thank you\.?|thanks for watching\.?|you|bye\.?|\.+|okay\.?)$/i;
export function createServerCaptions(AQ,{stream,onText,onError}){
  const SEG=6000;
  let want=false,fails=0,rec=null,ctx=null,an=null,loud=0,timer=0,busy=0;
  const mime=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg'].find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t))||'';
  const track=new MediaStream(stream.getAudioTracks());
  function meter(){
    try{ctx=new(window.AudioContext||window.webkitAudioContext)();an=ctx.createAnalyser();an.fftSize=1024;ctx.createMediaStreamSource(track).connect(an);
      const buf=new Uint8Array(an.fftSize);
      (function tick(){if(!want||!an)return;an.getByteTimeDomainData(buf);let m=0;for(let i=0;i<buf.length;i++)m=Math.max(m,Math.abs(buf[i]-128));if(m>loud)loud=m;setTimeout(tick,80)})();
    }catch{an=null}
  }
  function segment(){
    if(!want)return;
    loud=0;const chunks=[];
    try{rec=mime?new MediaRecorder(track,{mimeType:mime}):new MediaRecorder(track)}catch{want=false;onError('unsupported');return}
    rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
    rec.onstop=async()=>{
      const heard=loud,blob=new Blob(chunks,{type:rec&&rec.mimeType||mime||'audio/webm'});
      if(want)segment();
      if(heard<10||blob.size<2500||busy>2)return; // silence, tiny, or the server is behind
      busy++;
      try{
        const t=(await transcribe(AQ,blob)).replace(/\s+/g,' ').trim();
        fails=0;if(t&&!JUNK.test(t)&&want)onText(t,true);
      }catch{if(++fails>=4){want=false;onError('network')}}
      finally{busy--}
    };
    try{rec.start()}catch{want=false;onError('unsupported');return}
    timer=setTimeout(()=>{try{rec.state!=='inactive'&&rec.stop()}catch{}},SEG);
  }
  function start(){if(want)return true;want=true;meter();segment();return true}
  function stop(){want=false;clearTimeout(timer);try{rec&&rec.state!=='inactive'&&rec.stop()}catch{}rec=null;try{ctx&&ctx.close()}catch{}ctx=an=null}
  return {start,stop,on:()=>want};
}
