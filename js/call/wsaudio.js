// Call audio through the live room (WebSocket), used when a direct connection between two people is blocked.
// Voice is cut into 200 ms pieces, squeezed to 16 kHz phone-quality (mu-law, 16 KB/s) and played back with a small buffer.
const RATE=16000,CHUNK=RATE/5;
function mulaw(s){const B=0x84,C=32635;let x=Math.max(-1,Math.min(1,s))*32767|0;const sign=x<0?0x80:0;if(sign)x=-x;if(x>C)x=C;x+=B;let e=7;for(let m=0x4000;!(x&m)&&e>0;m>>=1)e--;const man=(x>>(e+3))&0x0f;return ~(sign|(e<<4)|man)&0xff}
const UNMU=new Float32Array(256);for(let i=0;i<256;i++){const u=~i&0xff,sign=u&0x80,e=(u>>4)&7,m=u&0x0f;let x=((m<<3)+0x84)<<e;x-=0x84;UNMU[i]=(sign?-x:x)/32768}
const b64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
const unb64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
let ctx=null;
export function audioCtx(){
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;
  if(!ctx)try{ctx=new C()}catch{return null}
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  return ctx;
}
// Sender: reads the mic and calls send(base64) every 200 ms while on.
export function createSender(stream,send,enabled){
  const c=audioCtx();if(!c)return {stop(){}};
  const src=c.createMediaStreamSource(stream),proc=c.createScriptProcessor(2048,1,1),mute=c.createGain();mute.gain.value=0;
  const step=c.sampleRate/RATE;let pos=0,acc=0,n=0;const buf=new Uint8Array(CHUNK);let bi=0;
  proc.onaudioprocess=e=>{
    const d=e.inputBuffer.getChannelData(0),on=enabled();
    for(let i=0;i<d.length;i++){
      acc+=d[i];n++;pos+=1;
      if(pos>=step){pos-=step;buf[bi++]=mulaw(on?acc/n:0);acc=0;n=0;
        if(bi===CHUNK){bi=0;if(on)send(b64(buf))}}
    }
  };
  src.connect(proc);proc.connect(mute);mute.connect(c.destination); // must reach the output or browsers stop calling it
  return {stop(){try{proc.disconnect();src.disconnect();mute.disconnect()}catch{}proc.onaudioprocess=null}};
}
// Receiver: plays pieces from one person in order, keeping ~250 ms buffered to hide network jitter.
export function createPlayer(){
  const c=audioCtx();let at=0;const out=c&&c.createGain();
  // send through an <audio> element too, so phones use the call speaker volume and echo cancelling sees it
  let el=null;
  if(c&&c.createMediaStreamDestination){const dst=c.createMediaStreamDestination();out.connect(dst);el=new Audio();el.autoplay=true;el.playsInline=true;el.srcObject=dst.stream;el.play().catch(()=>{out.connect(c.destination)})}
  else if(out)out.connect(c.destination);
  return {
    push(s){
      if(!c||typeof s!=='string'||s.length>20000)return;
      let u;try{u=unb64(s)}catch{return}
      const ab=c.createBuffer(1,u.length,RATE),ch=ab.getChannelData(0);for(let i=0;i<u.length;i++)ch[i]=UNMU[u[i]];
      const now=c.currentTime;
      if(at<now+0.05||at>now+1.2)at=now+0.25; // start, or resync after a gap / too much delay
      const n=c.createBufferSource();n.buffer=ab;n.connect(out);n.start(at);at+=ab.duration;
    },
    stop(){try{out.disconnect()}catch{}if(el){el.srcObject=null;el=null}}
  };
}
