import {createCall} from './manager.js';
import {audioCtx} from './wsaudio.js';
const AQ=window.AQ;
if(AQ&&AQ.hooks){
  const btn=AQ.$('#call-btn'),call=createCall(AQ);
  if(btn){
    // always visible so people can find it; starting a call with nobody else starts a live session and copies the invite link
    const sync=()=>{btn.hidden=false;btn.classList.toggle('live-on',call.inCall());const t=document.getElementById('call-t');if(t)t.textContent=call.inCall()?'Leave call':'Call'};
    AQ.hooks.callActive=on=>{if(!on)call.leave(false);sync()};
    AQ.hooks.callMessage=(p,who)=>call.onMessage(p,who);
    btn.addEventListener('click',()=>{
      if(call.inCall()){call.leave(true);sync();return}
      const live=AQ.hooks.liveActive&&AQ.hooks.liveActive(),api=AQ.hooks.liveApi;
      if(!live){
        if(!api){AQ.toast('Calls are not available right now.');return}
        audioCtx(); // unlock sound while the tap still counts (iPhone)
        api.start();
        setTimeout(()=>{call.join().then(sync)},700);return;
      }
      call.join().then(sync);sync()});
    sync();
  }
}
