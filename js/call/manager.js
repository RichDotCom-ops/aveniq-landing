// Mesh call: everyone connects directly to everyone else. Signals travel over the live room channel.
import {createPeer} from './peer.js';
import {createUI} from './ui.js';
const clip=(s,n)=>String(s==null?'':s).slice(0,n);
export function createCall(AQ){
  const H=AQ.hooks,peers=new Map(),names=new Map();
  let local=null,screenTrack=null,camTrack=null,inCall=false,ui;
  const state=()=>({mic:!!(local&&local.audio&&local.audio.enabled),cam:!!camTrack&&!screenTrack,share:!!screenTrack});
  const myKey=()=>H.liveKey&&H.liveKey();
  const raw=(k,d)=>H.liveSend&&H.liveSend(k,d);
  const me=()=>H.liveMe?H.liveMe():{name:'You',color:'#16803c'};
  function announce(to){raw('cstate',Object.assign({to},state()));ui.buttons(state());ui.setState(myKey(),state())}
  function videoTrack(){return screenTrack||camTrack||null}
  const joinedSound=new Set();
  function connectTo(who){
    if(peers.has(who.id))return peers.get(who.id);
    names.set(who.id,who);
    const peer=createPeer({
      send:d=>raw('sig',{to:who.id,d}),
      onStream:s=>{if(!joinedSound.has(who.id)){joinedSound.add(who.id);if(AQ.sound)AQ.sound('join')}ui.setStream(who.id,who.name,who.color,s)},
      onClose:()=>drop(who.id),
      audio:local&&local.audio,video:videoTrack()
    });
    peers.set(who.id,peer);ui.setStream(who.id,who.name,who.color,new MediaStream());
    return peer;
  }
  function drop(id){joinedSound.delete(id);if(AQ.sound)AQ.sound('leave');const p=peers.get(id);if(p){p.close();peers.delete(id)}ui.drop(id)}
  function maybeOffer(who){
    if(!inCall||peers.has(who.id))return;
    if(String(myKey())<String(who.id)){const p=connectTo(who);p.offer().catch(()=>drop(who.id));announce(who.id)} // lower key starts, so two people never both offer
  }
  function cleanSig(d){
    if(!d||typeof d!=='object')return null;
    if((d.t==='offer'||d.t==='answer')&&typeof d.sdp==='string'&&d.sdp.length<30000)return {t:d.t,sdp:d.sdp};
    if(d.t==='ice'&&d.c&&typeof d.c.candidate==='string'&&d.c.candidate.length<2000)return {t:'ice',c:{candidate:d.c.candidate,sdpMid:clip(d.c.sdpMid,20),sdpMLineIndex:Number(d.c.sdpMLineIndex)||0}};
    return null;
  }
  async function join(){
    if(inCall)return;
    try{const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1,sampleRate:48000}});local={stream:s,audio:s.getAudioTracks()[0]}}
    catch(e){AQ.toast(e&&e.name==='NotAllowedError'?'Microphone blocked. Allow it in your browser settings.':'Could not start the microphone.');return}
    inCall=true;ui.open();
    const m=me();ui.setLocal(myKey(),m.name,m.color,local.stream);announce();
    raw('chi',{});if(H.liveEvent)H.liveEvent('joined the call');
  }
  function leave(tell=true){
    if(!inCall)return;
    inCall=false;
    if(tell)raw('cbye',{});
    peers.forEach(p=>p.close());peers.clear();
    [local&&local.stream,screenTrack&&{getTracks:()=>[screenTrack]},camTrack&&{getTracks:()=>[camTrack]}].forEach(s=>{if(s)s.getTracks().forEach(t=>t.stop())});
    local=null;screenTrack=null;camTrack=null;ui.close();
  }
  const setVideo=()=>peers.forEach(p=>p.setTrack('video',videoTrack()).catch(()=>{}));
  const api={
    toggleMic(){if(!local)return;local.audio.enabled=!local.audio.enabled;announce()},
    async toggleCam(){
      if(!inCall)return;
      if(camTrack){camTrack.stop();camTrack=null}
      else{try{const s=await navigator.mediaDevices.getUserMedia({video:{width:640,height:360}});camTrack=s.getVideoTracks()[0]}catch{AQ.toast('Could not start the camera.');return}}
      setVideo();showLocal();announce();
    },
    async toggleShare(){
      if(!inCall)return;
      if(screenTrack){screenTrack.stop();screenTrack=null;setVideo();showLocal();announce();return}
      try{const s=await navigator.mediaDevices.getDisplayMedia({video:true});screenTrack=s.getVideoTracks()[0]}catch{return}
      screenTrack.onended=()=>{if(screenTrack){screenTrack=null;setVideo();showLocal();announce()}};
      setVideo();showLocal();announce();if(H.liveEvent)H.liveEvent('shared their screen');
    },
    leave:()=>leave(true)
  };
  function showLocal(){const m=me(),v=videoTrack();ui.setLocal(myKey(),m.name,m.color,v?new MediaStream([v]):local.stream)}
  ui=createUI(AQ,api);
  return {
    join,leave,inCall:()=>inCall,
    onMessage(p,who){
      const k=p.k;
      if(k==='chi'){if(inCall){raw('chere',{to:who.id});maybeOffer(who)}}
      else if(k==='chere'){if(p.to===myKey())maybeOffer(who)}
      else if(k==='sig'){
        if(p.to!==myKey()||!inCall)return;
        const d=cleanSig(p.d);if(!d)return;
        const peer=connectTo(who);peer.onSignal(d).catch(()=>{});
        if(d.t==='offer')announce(who.id);
      }
      else if(k==='cstate'){if(p.to&&p.to!==myKey())return;if(inCall&&peers.has(who.id))ui.setState(who.id,{mic:p.mic!==false,cam:!!p.cam,share:!!p.share})}
      else if(k==='cbye')drop(who.id);
    }
  };
}
