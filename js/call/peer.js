// One direct audio/video connection to one other person (WebRTC). The live room only carries the handshake.
const STUN={urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']};
let ICE={iceServers:[STUN]};
// Relay (TURN) servers help people on phone data or strict office Wi-Fi connect. They come from the server when configured.
export function setRelays(list){
  const ok=(Array.isArray(list)?list:[]).filter(s=>s&&(typeof s.urls==='string'||Array.isArray(s.urls))).slice(0,8)
    .map(s=>({urls:s.urls,username:s.username,credential:s.credential}));
  ICE={iceServers:[STUN].concat(ok)};
}
export function createPeer({send,onStream,onClose,audio,video}){
  const pc=new RTCPeerConnection(ICE);
  const a=pc.addTransceiver('audio',{direction:'sendrecv'}),v=pc.addTransceiver('video',{direction:'sendrecv'});
  if(audio)a.sender.replaceTrack(audio);
  if(video)v.sender.replaceTrack(video);
  const stream=new MediaStream(),queue=[];let ready=false;
  pc.onicecandidate=e=>{if(e.candidate)send({t:'ice',c:{candidate:e.candidate.candidate,sdpMid:e.candidate.sdpMid,sdpMLineIndex:e.candidate.sdpMLineIndex}})};
  pc.ontrack=e=>{if(!stream.getTracks().includes(e.track))stream.addTrack(e.track);onStream(stream)};
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'||pc.connectionState==='closed')onClose()};
  const flush=async()=>{ready=true;while(queue.length)await pc.addIceCandidate(queue.shift()).catch(()=>{})};
  return {
    async offer(){const o=await pc.createOffer();await pc.setLocalDescription(o);send({t:'offer',sdp:o.sdp})},
    async onSignal(d){
      if(d.t==='offer'){await pc.setRemoteDescription({type:'offer',sdp:d.sdp});await flush();const an=await pc.createAnswer();await pc.setLocalDescription(an);send({t:'answer',sdp:an.sdp})}
      else if(d.t==='answer'){await pc.setRemoteDescription({type:'answer',sdp:d.sdp});await flush()}
      else if(d.t==='ice'){if(ready)await pc.addIceCandidate(d.c).catch(()=>{});else queue.push(d.c)}
    },
    setTrack(kind,track){return (kind==='audio'?a:v).sender.replaceTrack(track)},
    close(){try{pc.close()}catch{}}
  };
}
