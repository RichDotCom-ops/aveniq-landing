// Camera and screen through the live room (WebSocket) when a direct connection is blocked.
// Sends small JPEG snapshots: camera ~3 per second, screen ~1 per second. Receivers draw them into a canvas stream.
const SPEC={cam:{w:320,fps:3,q:.55},screen:{w:1100,fps:1,q:.6}};
const MAX=170000; // keep each message well under the room's size limit
// Sender for one video track. send(base64jpeg) is called on a timer while the track is live.
export function createFrameSender(track,kind,send){
  const sp=SPEC[kind],v=document.createElement('video');v.muted=true;v.playsInline=true;v.srcObject=new MediaStream([track]);v.play().catch(()=>{});
  const c=document.createElement('canvas'),g=c.getContext('2d');let q=sp.q,w=sp.w,stopped=false;
  const tick=()=>{
    if(stopped||track.readyState!=='live'||!v.videoWidth)return;
    const s=Math.min(1,w/v.videoWidth);c.width=Math.round(v.videoWidth*s);c.height=Math.round(v.videoHeight*s);
    g.drawImage(v,0,0,c.width,c.height);
    let d=c.toDataURL('image/jpeg',q).slice(23); // drop "data:image/jpeg;base64,"
    if(d.length>MAX){q=Math.max(.3,q-.1);if(q<=.3)w=Math.max(480,w-200);d=c.toDataURL('image/jpeg',q).slice(23)}
    if(d.length<=MAX)send(d);
  };
  const iv=setInterval(tick,1000/sp.fps);
  return {stop(){stopped=true;clearInterval(iv);v.srcObject=null}};
}
// Receiver: one canvas-backed stream per person and kind.
export function createFrameView(){
  const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d');
  const stream=c.captureStream?c.captureStream():null;let busy=false;
  return {
    stream,
    push(d){
      if(busy||typeof d!=='string'||d.length>MAX+1000||!/^[A-Za-z0-9+/=]+$/.test(d.slice(0,200)))return;
      busy=true;const im=new Image();
      im.onload=()=>{busy=false;if(c.width!==im.width||c.height!==im.height){c.width=im.width;c.height=im.height}g.drawImage(im,0,0)};
      im.onerror=()=>{busy=false};im.src='data:image/jpeg;base64,'+d;
    },
    stop(){try{stream&&stream.getTracks().forEach(t=>t.stop())}catch{}}
  };
}
