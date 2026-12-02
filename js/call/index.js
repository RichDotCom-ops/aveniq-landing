import {createCall} from './manager.js';
const AQ=window.AQ;
if(AQ&&AQ.hooks){
  const btn=AQ.$('#call-btn'),call=createCall(AQ);
  if(btn){
    const sync=()=>{btn.hidden=!(AQ.hooks.liveActive&&AQ.hooks.liveActive());btn.classList.toggle('live-on',call.inCall())};
    AQ.hooks.callActive=on=>{if(!on)call.leave(false);sync()};
    AQ.hooks.callMessage=(p,who)=>call.onMessage(p,who);
    btn.addEventListener('click',()=>{if(call.inCall())call.leave(true);else call.join().then(sync);sync()});
    sync();
  }
}
