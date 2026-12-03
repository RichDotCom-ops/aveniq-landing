// Call across blocked networks: direct connection is made impossible, so audio must go through the live room.
// NODE_PATH=$(npm root -g) node tests/call-relay.js (needs local server on :8099)
const {chromium}=require('playwright');
const FAKE=`
(function(){
 function mk(){return {channel(name,cfg){const key=cfg.config.presence.key;const bc=new BroadcastChannel('rt-'+name);const h={};let tracked=null;const peers={};
  const self={on(type,flt,cb){const k=type+((flt&&flt.event)||'');(h[k]||(h[k]=[])).push(cb);return self},
   subscribe(cb){setTimeout(()=>{cb('SUBSCRIBED');bc.postMessage({t:'hello',key})},30);return self},
   track(p){tracked=p;peers[key]=p;bc.postMessage({t:'pres',key,p});fire()},
   presenceState(){const o={};Object.keys(peers).forEach(k=>o[k]=[peers[k]]);return o},
   send(m){bc.postMessage({t:'msg',payload:m.payload});return Promise.resolve('ok')}};
  function fire(){(h['presencesync']||[]).forEach(f=>f())}
  bc.onmessage=e=>{const d=e.data;if(d.t==='msg'){(h['broadcastm']||[]).forEach(f=>f({payload:d.payload}))}else if(d.t==='pres'){peers[d.key]=d.p;fire()}else if(d.t==='hello'&&tracked){bc.postMessage({t:'pres',key,p:tracked})}};
  return self},removeChannel(){}}}
 let _a;Object.defineProperty(window,'AQ',{configurable:true,get(){return _a},set(v){_a=v;try{v.rt=()=>window.__fake||(window.__fake=mk())}catch(e){}}});
})();`;
(async()=>{
 const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--auto-select-desktop-capture-source=Entire screen']});
 const ctx=await b.newContext({viewport:{width:1100,height:800},permissions:['microphone','camera']});
 const errs=[];
 const mkPage=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(/call|ice|peer/i.test(m.text()))console.log('  console:',m.text().slice(0,120))});await p.addInitScript(FAKE);await p.addInitScript(()=>{const O=window.RTCPeerConnection;window.__pcs=[];window.RTCPeerConnection=function(...a){const pc=new O(...a);window.__pcs.push(pc);const srd=pc.setRemoteDescription.bind(pc);pc.setRemoteDescription=d=>srd({type:d.type,sdp:d.sdp.split('\r\n').filter(l=>!/^a=candidate/.test(l)).join('\r\n')});pc.addIceCandidate=()=>Promise.resolve();return pc};window.RTCPeerConnection.prototype=O.prototype;
 window.__played=0;window.__loud=0;const st=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){window.__played++;try{const d=this.buffer.getChannelData(0);let m=0;for(let i=0;i<d.length;i++)m=Math.max(m,Math.abs(d[i]));if(m>0.01)window.__loud++}catch(e){}return st.apply(this,a)}});await p.addInitScript(()=>{try{localStorage.setItem('aq_tour_done2','1')}catch(e){}});return p};
 const host=await mkPage();
 await host.goto('http://localhost:8099/index.html',{waitUntil:'load'});await host.waitForTimeout(1200);
 await host.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Essential only/.test(x.textContent));b&&b.click();me={id:'h1',email:'h@x.y',name:'Hassen'};go('app','new');});
 await host.waitForTimeout(400);
 await host.evaluate(()=>AQ.hooks.liveApi.start());await host.waitForTimeout(800);
 const room=await host.evaluate(()=>AQ.hooks.liveApi.session().room);
 const guest=await mkPage();await guest.addInitScript(()=>{try{localStorage.clear();localStorage.setItem('aq_tour_done2','1')}catch(e){}});
 await guest.goto('http://localhost:8099/index.html?live='+room,{waitUntil:'load'});await guest.waitForTimeout(3000);
 for(const [n,p] of [['host',host],['guest',guest]]){console.log(n,'call btn',await p.evaluate(()=>{const c=document.getElementById('call-btn');return c&&!c.hidden}))}
 await host.evaluate(()=>document.getElementById('call-btn').click());await host.waitForTimeout(800);
 await guest.evaluate(()=>document.getElementById('call-btn').click());await guest.waitForTimeout(16000);
 for(const [n,p] of [['host',host],['guest',guest]]){
  console.log(n,await p.evaluate(()=>{const t=[...document.querySelectorAll('#call .tile')].map(x=>({nm:x.querySelector('.nm').textContent,aud:(x.querySelector('audio').srcObject&&x.querySelector('audio').srcObject.getAudioTracks().length)||0,paused:x.querySelector('audio').paused}));return JSON.stringify({open:!document.getElementById('call').hidden,tiles:t})}));
 }
 await host.evaluate(()=>document.querySelector('#call .cb[title^="Camera"]').click());await host.waitForTimeout(1500);
 await host.evaluate(()=>document.querySelector('#call .cb[title^="Share"]').click());await host.waitForTimeout(5000);
 console.log('guest sees share:',await guest.evaluate(()=>JSON.stringify([...document.querySelectorAll('#call .tile')].map(x=>({nm:x.querySelector('.nm').textContent,cls:x.className,flag:x.querySelector('.fl').textContent,vw:x.querySelector('video').videoWidth})))));
 for(const [n,p] of [['host',host],['guest',guest]]){console.log(n,'relay',await p.evaluate(()=>JSON.stringify({pieces:window.__played,withSound:window.__loud,labels:[...document.querySelectorAll('#call .tile .cn')].map(e=>e.hidden?'':e.textContent),pc:window.__pcs.map(x=>x.connectionState)})))}
 console.log('errors',errs);await b.close();})();
