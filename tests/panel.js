// Meeting panel: collapse, resize, and switching Document/Canvas/Plan must keep the call going.
// NODE_PATH=$(npm root -g) node tests/panel.js (needs local server on :8099)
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
 const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
 const ctx=await b.newContext({viewport:{width:1400,height:860},permissions:['microphone','camera']});
 const errs=[];const out=(...a)=>console.log(...a);
 const mkPage=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.addInitScript(FAKE);await p.addInitScript(()=>{const O=window.RTCPeerConnection;window.__pcs=[];window.RTCPeerConnection=function(...a){const pc=new O(...a);window.__pcs.push(pc);return pc};window.RTCPeerConnection.prototype=O.prototype});await p.addInitScript(()=>{try{localStorage.setItem('aq_tour_done2','1')}catch(e){}});return p};
 const host=await mkPage();
 await host.goto('http://localhost:8099/index.html',{waitUntil:'load'});await host.waitForTimeout(1200);
 await host.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Essential only/.test(x.textContent));b&&b.click();me={id:'h1',email:'h@x.y',name:'Hassen'};go('app','new');});
 await host.waitForTimeout(400);await host.evaluate(()=>AQ.hooks.liveApi.start());await host.waitForTimeout(800);
 const room=await host.evaluate(()=>AQ.hooks.liveApi.session().room);
 const guest=await mkPage();await guest.addInitScript(()=>{try{localStorage.clear();localStorage.setItem('aq_tour_done2','1')}catch(e){}});
 await guest.goto('http://localhost:8099/index.html?live='+room,{waitUntil:'load'});await guest.waitForTimeout(3000);
 await host.evaluate(()=>document.getElementById('call-btn').click());await host.waitForTimeout(800);
 await guest.evaluate(()=>document.getElementById('call-btn').click());await host.waitForTimeout(6000);
 const st=()=>host.evaluate(()=>{const c=document.getElementById('call'),r=c.getBoundingClientRect();return {open:!c.hidden,cls:c.className,w:Math.round(r.width),pad:getComputedStyle(document.body).paddingRight,pcs:window.__pcs.map(p=>p.connectionState).join(','),body:document.body.className}});
 const rx=()=>host.evaluate(async()=>{let n=0;for(const pc of window.__pcs){(await pc.getStats()).forEach(r=>{if(r.type==='inbound-rtp'&&r.kind==='audio')n+=r.bytesReceived})}return n});
 out('start',JSON.stringify(await st()));
 // side-by-side, then drag the grip
 await host.evaluate(()=>document.querySelector('#call .cm[aria-label^="Side by side"]').click());await host.waitForTimeout(400);
 out('split',JSON.stringify(await st()));
 const g=await host.$('#call .call-grip');const gb=await g.boundingBox();
 await host.mouse.move(gb.x+5,gb.y+gb.height/2);await host.mouse.down();await host.mouse.move(gb.x-250,gb.y+gb.height/2,{steps:8});await host.mouse.up();await host.waitForTimeout(300);
 out('after drag wider',JSON.stringify(await st()),'saved',await host.evaluate(()=>localStorage.getItem('aq_callw')));
 await host.screenshot({path:'/tmp/claude-0/w/panel_split.png'});
 // collapse
 const r0=await rx();
 await host.evaluate(()=>document.querySelector('#call .cmin').click());await host.waitForTimeout(400);
 out('collapsed',JSON.stringify(await st()));
 await host.screenshot({path:'/tmp/claude-0/w/panel_mini.png'});
 // switch sections while collapsed and expanded
 for(const k of ['sketch','plan','notes','all']){await host.evaluate(k=>AQ.hooks.showSection(k),k);await host.waitForTimeout(500)}
 await host.waitForTimeout(1500);const r1=await rx();
 out('after switching while collapsed',JSON.stringify(await st()),'audio still flowing',r1>r0,r0,'->',r1);
 await host.evaluate(()=>document.querySelector('#call .cmin').click());await host.waitForTimeout(400);
 out('expanded again',JSON.stringify(await st()));
 for(const k of ['plan','sketch','notes']){await host.evaluate(k=>AQ.hooks.showSection(k),k);await host.waitForTimeout(400)}
 const r2=await rx();out('after switching expanded: still in call',JSON.stringify(await st()),'audio flowing',r2>r1);
 // floating resize
 await host.evaluate(()=>document.querySelector('#call .cm[aria-label="Floating window"]').click());await host.waitForTimeout(300);
 const g2=await host.$('#call .call-grip');const gb2=await g2.boundingBox();
 await host.mouse.move(gb2.x+5,gb2.y+gb2.height/2);await host.mouse.down();await host.mouse.move(gb2.x+200,gb2.y+gb2.height/2,{steps:6});await host.mouse.up();await host.waitForTimeout(300);
 out('float resized',JSON.stringify(await st()));
 // phone: collapse full-screen call
 await host.setViewportSize({width:390,height:800});await host.waitForTimeout(500);
 out('phone',JSON.stringify(await st()));
 await host.evaluate(()=>document.querySelector('#call .cmin').click());await host.waitForTimeout(400);
 out('phone collapsed',JSON.stringify(await st()));
 await host.screenshot({path:'/tmp/claude-0/w/panel_phone_mini.png'});
 console.log('errors',errs);await b.close();
})();
