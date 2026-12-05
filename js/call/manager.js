// Mesh call: everyone connects directly to everyone else. Signals travel over the live room channel.
import {createPeer,setRelays} from './peer.js';
import {createUI} from './ui.js';
import {createSender,createPlayer,audioCtx} from './wsaudio.js';
import {createFrameSender,createFrameView} from './wsvideo.js';
import {createCaptions,createServerCaptions,captionsSupported} from './captions.js';
const clip=(s,n)=>String(s==null?'':s).slice(0,n);
export function createCall(AQ){
  const H=AQ.hooks,peers=new Map(),names=new Map();
  let local=null,screenTrack=null,camTrack=null,inCall=false,ui;
  // captions + transcript (kept only in memory, for the summary)
  let relaysAt=0,ccOn=false,caps=null,lastInterim=0,transcript=[],summarized=false,summarizing=false;
  const MAX_LINES=500;
  const words=()=>transcript.reduce((n,l)=>n+l.t.split(/\s+/).length,0);
  function addLine(id,name,color,t){
    transcript.push({id,n:name,c:color,t,at:Date.now()});
    if(transcript.length>MAX_LINES)transcript.shift();
  }
  function startCaps(){
    const m0=()=>({m:me(),k:myKey()});
    const onText=(t,fin)=>{
      const m=me(),k=myKey();
      t=t.slice(0,300);
      ui.setCaption(k,m.name,m.color,t,fin);
      if(fin){addLine(k,m.name,m.color,t);raw('cap',{t,fin:1})}
      else if(Date.now()-lastInterim>350){lastInterim=Date.now();raw('cap',{t,fin:0})}
    };
    const useServer=()=>{
      if(!(local&&local.stream)||!window.MediaRecorder){AQ.toast('This browser cannot caption your voice. You will still see everyone else\'s captions.');return false}
      if(caps)caps.stop();
      caps=createServerCaptions(AQ,{stream:local.stream,onText,onError:()=>{ccOn=false;ui.setCC(false);AQ.toast('Captions could not reach the speech service.')}});
      return caps.start();
    };
    if(!captionsSupported())return useServer();
    if(!caps)caps=createCaptions({
      onText,
      onError:why=>{
        if(why==='network'&&ccOn){useServer();return}  // browser speech service unreachable: transcribe on our server instead
        ccOn=false;ui.setCC(false);AQ.toast(why==='blocked'?'Microphone access for captions was blocked.':'Captions lost their connection to the speech service.');
      }
    });
    return caps.start();
  }
  async function summarize(auto){
    if(summarizing)return;
    if(words()<20){AQ.toast(ccOn||transcript.length?'Not enough captions yet. Keep talking, then try again.':'Turn on captions (CC) so Marrow can hear the call.');return}
    if(!(H.liveSummary)){AQ.toast('Summaries need a live session.');return}
    summarizing=true;ui.summaryBusy(true);
    try{
      const text=transcript.map(l=>l.n+': '+l.t).join('\n').slice(-14000);
      let tok=AQ.cfg.key;
      try{const sb=AQ.sb(),st=AQ.state();if(sb&&st.me){const r=await sb.auth.getSession();if(r.data&&r.data.session)tok=r.data.session.access_token}}catch{}
      const r=await fetch(AQ.cfg.stt.replace('aveniq-stt','aveniq-ai'),{method:'POST',headers:{'Content-Type':'application/json',apikey:AQ.cfg.key,Authorization:'Bearer '+tok},body:JSON.stringify({mode:'summary',transcript:text})});
      const j=await r.json().catch(()=>({}));
      if(!j.ok||!j.summary){AQ.toast(j&&j.error==='limit'&&j.msg?j.msg:'The AI could not summarize the call right now.');return}
      const S=j.summary,out=['Call summary (AI)',S.summary||'Not much was said.'];
      if(S.decisions.length)out.push('','Decisions',...S.decisions.map(x=>'• '+x));
      if(S.actions.length)out.push('','Action items',...S.actions.map(a=>'• '+a.task+(a.owners.length?' ('+a.owners.map(o=>'@'+o.replace(/^@/,'')).join(', ')+')':'')));
      if(S.open.length)out.push('','Still open',...S.open.map(x=>'• '+x));
      out.push('','Made from auto-generated captions, so check the details.');
      H.liveSummary(out.join('\n'));summarized=true;
      AQ.toast('Summary posted to the chat.');
    }catch{AQ.toast('Could not reach the AI. Try again in a moment.')}
    finally{summarizing=false;ui.summaryBusy(false)}
  }
  H.callSumSeen=()=>{summarized=true};
  H.callTranscript=()=>transcript.map(l=>l.n+': '+l.t).join('\n').slice(-5000);
  const state=()=>({mic:!!(local&&local.audio&&local.audio.enabled),cam:!!camTrack,share:!!screenTrack});
  const myKey=()=>H.liveKey&&H.liveKey();
  const raw=(k,d)=>H.liveSend&&H.liveSend(k,d);
  const me=()=>H.liveMe?H.liveMe():{name:'You',color:'#16803c'};
  function announce(to){raw('cstate',Object.assign({to},state()));ui.buttons(state());ui.setState(myKey(),state())}
  function videoTrack(){return camTrack||null}
  const remoteScreens=new Map(),remoteState=new Map();
  const joinedSound=new Set(),slow=new Map();
  // When a direct connection is blocked (different networks), audio goes through the live room instead.
  const relay=new Set(),players=new Map(),views=new Map();let sender=null,relayNote=false,fsCam=null,fsScr=null;
  function ensureSender(){
    if(!sender&&relay.size&&local)sender=createSender(local.stream,d=>raw('aud',{d}),()=>!!(local&&local.audio&&local.audio.enabled));
    // camera / screen snapshots only while someone is on the room route
    const want=relay.size>0;
    if(want&&camTrack&&!fsCam)fsCam=createFrameSender(camTrack,'cam',d=>raw('vf',{s:0,d}));
    if((!want||!camTrack)&&fsCam){fsCam.stop();fsCam=null}
    if(want&&screenTrack&&!fsScr)fsScr=createFrameSender(screenTrack,'screen',d=>raw('vf',{s:1,d}));
    if((!want||!screenTrack)&&fsScr){fsScr.stop();fsScr=null}
  }
  function view(id,s){const k=id+':'+s;let v=views.get(k);if(!v){v=createFrameView();views.set(k,v);const w=names.get(id)||{};if(s===0)ui.setStream(id,w.name,w.color,v.stream);else remoteScreens.set(id,v.stream)}return v}
  function stopViews(id){[0,1].forEach(s=>{const k=id+':'+s,v=views.get(k);if(v){v.stop();views.delete(k)}})}
  function goRelay(id,tell){
    if(!inCall||relay.has(id))return;
    relay.add(id);const t=slow.get(id);if(t){clearTimeout(t);slow.delete(id)}
    const p=peers.get(id);if(p){p.close();peers.delete(id)}
    remoteScreens.delete(id);ui.setScreen(id,'','',null);
    if(tell)raw('crelay',{to:id});
    if(!players.has(id))players.set(id,createPlayer());
    ensureSender();ui.setConn(id,'relay');
    if(!joinedSound.has(id)){joinedSound.add(id);if(AQ.sound)AQ.sound('join')}
    if(!relayNote){relayNote=true;AQ.toast('Connected through Marrow. Video and screen share are lower quality on this route.')}
  }
  function connectTo(who,offerer){
    if(peers.has(who.id))return peers.get(who.id);
    names.set(who.id,who);
    const peer=createPeer({
      send:d=>raw('sig',{to:who.id,d}),
      onScreen:s=>{remoteScreens.set(who.id,s);const st=remoteState.get(who.id);if(st&&st.share)ui.setScreen(who.id,who.name,who.color,s)},
      onStream:s=>{if(!joinedSound.has(who.id)){joinedSound.add(who.id);if(AQ.sound)AQ.sound('join')}ui.setStream(who.id,who.name,who.color,s)},
      onClose:()=>drop(who.id),
      onFail:()=>goRelay(who.id,true),
      onState:st=>ui.setConn(who.id,st),
      onUp:()=>{const t=slow.get(who.id);if(t){clearTimeout(t);slow.delete(who.id)}},
      audio:local&&local.audio,video:videoTrack(),screen:screenTrack,offerer:!!offerer
    });
    peers.set(who.id,peer);ui.setStream(who.id,who.name,who.color,new MediaStream());
    slow.set(who.id,setTimeout(()=>{slow.delete(who.id);if(peers.get(who.id)===peer)goRelay(who.id,true)},10000));
    return peer;
  }
  function drop(id){const sl=slow.get(id);if(sl){clearTimeout(sl);slow.delete(id)}relay.delete(id);const pl=players.get(id);if(pl){pl.stop();players.delete(id)}stopViews(id);remoteScreens.delete(id);remoteState.delete(id);if(!relay.size&&sender){sender.stop();sender=null}ensureSender();joinedSound.delete(id);if(AQ.sound)AQ.sound('leave');const p=peers.get(id);if(p){p.close();peers.delete(id)}ui.drop(id)}
  function maybeOffer(who){
    if(!inCall||peers.has(who.id)||relay.has(who.id))return;
    if(String(myKey())<String(who.id)){const p=connectTo(who,true);p.offer().catch(()=>drop(who.id));announce(who.id)} // lower key starts, so two people never both offer
  }
  function cleanSig(d){
    if(!d||typeof d!=='object')return null;
    if((d.t==='offer'||d.t==='answer')&&typeof d.sdp==='string'&&d.sdp.length<30000)return {t:d.t,sdp:d.sdp};
    if(d.t==='ice'&&d.c&&typeof d.c.candidate==='string'&&d.c.candidate.length<2000)return {t:'ice',c:{candidate:d.c.candidate,sdpMid:clip(d.c.sdpMid,20),sdpMLineIndex:Number(d.c.sdpMLineIndex)||0}};
    return null;
  }
  async function join(){
    if(inCall)return;
    window.mtrack&&window.mtrack('call_start');
    audioCtx(); // unlock sound now, while the tap still counts (iPhone)
    try{const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1,sampleRate:48000}});local={stream:s,audio:s.getAudioTracks()[0]}}
    catch(e){AQ.toast(e&&e.name==='NotAllowedError'?'Microphone blocked. Allow it in your browser settings.':'Could not start the microphone.');return}
    // get relay servers first (4s max) so the connection can cross any network; calls still start without them
    if(!relaysAt||Date.now()-relaysAt>3e6){relaysAt=Date.now();await fetch(AQ.cfg.stt.replace('aveniq-stt','aveniq-turn'),{method:'POST',headers:{'Content-Type':'application/json',apikey:AQ.cfg.key,Authorization:'Bearer '+AQ.cfg.key},body:'{}',signal:AbortSignal.timeout?AbortSignal.timeout(4000):undefined}).then(r=>r.json()).then(j=>{if(j&&j.ok&&Array.isArray(j.iceServers))setRelays(j.iceServers)}).catch(()=>{relaysAt=0})}
    inCall=true;transcript=[];summarized=false;ui.open();
    const m=me();ui.setLocal(myKey(),m.name,m.color,local.stream);announce();
    raw('chi',{});if(H.liveEvent)H.liveEvent('joined the call');
  }
  function leave(tell=true){
    if(!inCall)return;
    inCall=false;
    if(caps){caps.stop()}ccOn=false;ui.setCC(false);ui.clearCaptions();
    const offer=tell&&!summarized&&words()>=40&&H.liveSummary;
    if(tell)raw('cbye',{});
    peers.forEach(p=>p.close());peers.clear();
    relay.clear();players.forEach(p=>p.stop());players.clear();if(sender){sender.stop();sender=null}relayNote=false;ensureSender();views.forEach(v=>v.stop());views.clear();remoteScreens.clear();remoteState.clear();
    [local&&local.stream,screenTrack&&{getTracks:()=>[screenTrack]},camTrack&&{getTracks:()=>[camTrack]}].forEach(s=>{if(s)s.getTracks().forEach(t=>t.stop())});
    local=null;screenTrack=null;camTrack=null;ui.close();
    if(offer)ui.offerSummary(()=>summarize(true),()=>{transcript=[]});else transcript=[];
  }
  const setVideo=()=>{peers.forEach(p=>{p.setTrack('video',camTrack).catch(()=>{});p.setTrack('screen',screenTrack).catch(()=>{})});ensureSender()};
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
      try{const s=await navigator.mediaDevices.getDisplayMedia({video:true});screenTrack=s.getVideoTracks()[0]}catch(e){if(!(e&&(e.name==='NotAllowedError'||e.name==='AbortError')))AQ.toast('Your browser could not share the screen.');return}
      screenTrack.onended=()=>{if(screenTrack){screenTrack=null;setVideo();showLocal();announce()}};
      setVideo();showLocal();announce();if(H.liveEvent)H.liveEvent('shared their screen');
    },
    toggleCaptions(){
      if(!inCall)return;
      ccOn=!ccOn;ui.setCC(ccOn);
      if(ccOn){
        let seen=false;try{seen=sessionStorage.getItem('aq_cc_note')==='1'}catch{}
        if(!seen){AQ.toast('Captions on. Your browser turns your voice into text and shares the words with this call.');try{sessionStorage.setItem('aq_cc_note','1')}catch{}}
        startCaps();
      }else{if(caps)caps.stop();caps=null;ui.clearCaptions()}
    },
    summarize:()=>summarize(false),
    leave:()=>leave(true)
  };
  function showLocal(){const m=me(),v=camTrack;ui.setLocal(myKey(),m.name,m.color,v?new MediaStream([v]):local.stream);ui.setState(myKey(),state());ui.setScreen(myKey(),m.name+' (you)',m.color,screenTrack?new MediaStream([screenTrack]):null)}
  ui=createUI(AQ,api);
  return {
    join,leave,inCall:()=>inCall,
    onMessage(p,who){
      const k=p.k;
      if(k==='chi'){if(inCall){raw('chere',{to:who.id});maybeOffer(who)}}
      else if(k==='chere'){if(p.to===myKey())maybeOffer(who)}
      else if(k==='sig'){
        if(p.to!==myKey()||!inCall||relay.has(who.id))return;
        const d=cleanSig(p.d);if(!d)return;
        const peer=connectTo(who);peer.onSignal(d).catch(()=>{});
        if(d.t==='offer')announce(who.id);
      }
      else if(k==='cstate'){if(p.to&&p.to!==myKey())return;if(inCall&&(peers.has(who.id)||relay.has(who.id))){const st={mic:p.mic!==false,cam:!!p.cam,share:!!p.share};remoteState.set(who.id,st);ui.setState(who.id,st);ui.setScreen(who.id,who.name,who.color,st.share?remoteScreens.get(who.id)||null:null)}}
      else if(k==='cap'){
        if(!inCall||typeof p.t!=='string')return;
        const t=clip(p.t,300).trim();if(!t)return;
        if(ccOn)ui.setCaption(who.id,who.name,who.color,t,p.fin===1);
        if(p.fin===1)addLine(who.id,who.name,who.color,t);
      }
      else if(k==='crelay'){if(p.to===myKey())goRelay(who.id,false)}
      else if(k==='vf'){if(inCall&&relay.has(who.id)&&(p.s===0||p.s===1)){view(who.id,p.s).push(p.d);if(p.s===1){const st=remoteState.get(who.id);if(st&&st.share)ui.setScreen(who.id,who.name,who.color,remoteScreens.get(who.id))}}}
      else if(k==='aud'){if(inCall&&relay.has(who.id)){const pl=players.get(who.id);if(pl)pl.push(p.d)}}
      else if(k==='cbye')drop(who.id);
    }
  };
}
