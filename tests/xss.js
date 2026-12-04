// Attack test: a guest in a live room sends booby-trapped messages; nothing may run on the host.
// NODE_PATH=$(npm root -g) node tests/xss.js (needs local server on :8099)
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

const P='<img src=x onerror="window.__pwn=(window.__pwn||0)+1">';
const PA='" onmouseover="window.__pwn=1" x="';
(async()=>{
 const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
 const ctx=await b.newContext({viewport:{width:1100,height:800},permissions:['microphone','camera']});
 const errs=[];
 const mkPage=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.addInitScript(FAKE);await p.addInitScript(()=>{try{localStorage.setItem('aq_tour_done2','1')}catch(e){}});return p};
 const host=await mkPage();
 await host.goto('http://localhost:8099/index.html',{waitUntil:'load'});await host.waitForTimeout(1200);
 await host.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Essential only/.test(x.textContent));b&&b.click();me={id:'h1',email:'h@x.y',name:'Hassen'};go('app','new');});
 await host.waitForTimeout(400);await host.evaluate(()=>AQ.hooks.liveApi.start());await host.waitForTimeout(800);
 const room=await host.evaluate(()=>AQ.hooks.liveApi.session().room);
 const bad=await mkPage();await bad.addInitScript(()=>{try{localStorage.clear();localStorage.setItem('aq_tour_done2','1')}catch(e){}});
 await bad.goto('http://localhost:8099/index.html?live='+room,{waitUntil:'load'});await bad.waitForTimeout(3000);
 // send raw broadcast messages straight onto the channel, pretending to be anyone
 await bad.evaluate(([P,PA])=>{
  const ch=window.__fake.channel('aveniq-live-'+new URLSearchParams(location.search).get('live'),{config:{presence:{key:'evil'}}});
  const s=(k,d,extra)=>ch.send({payload:Object.assign({f:'evil'+(extra||''),n:P,c:'red;background:url(javascript:alert(1))',k},d)});
  const id=()=>Math.random().toString(36).slice(2,12);
  ch.track({id:'evil',name:P,color:PA,host:true});
  s('chat',{id:id(),at:Date.now(),u:'evil',t:P+' [x](javascript:alert(1)) @'+P});
  s('evt',{id:id(),at:Date.now(),u:'evil',e:P});
  s('sum',{id:id(),at:Date.now(),t:P});
  s('cmt',{c:{id:'abc123def',u:'evil',n:P,c:PA,t:P,q:P,at:Date.now(),v:1}});
  s('cmt',{c:{id:PA,u:'evil',n:'x',c:'#fff',t:'x',at:Date.now(),v:1}});
  s('cur',{x:10,y:10,nm:P});s('tcur',{p:1,nm:P});
  s('voice',{m:P,u:P,d:3});
  s('cstate',{mic:true,cam:true,share:true});
  s('chi',{});s('cap',{t:P,fin:1});
  s('vf',{s:1,d:'"><img src=x onerror=window.__pwn=1>'});
  s('aud',{d:P});
  s('roles',{def:'edit',r:{}});
 },[P,PA]);
 await host.waitForTimeout(1500);
 // open chat + comments on host so everything renders
 await host.evaluate(()=>{const c=document.getElementById('chat-btn');c&&c.click()});await host.waitForTimeout(400);
 await host.evaluate(()=>{const c=document.querySelector('.cmbtn,[aria-label="Comment"],#cm-btn');c&&c.click()});await host.waitForTimeout(400);
 // organize with a poisoned AI answer
 await host.route(/functions\/v1\//,r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,plan:{actions:[{t:P,o:[P]}],decisions:[P],blockers:[P],summary:P}})}));
 await host.evaluate(()=>{setTab('plan',1)});await host.evaluate(()=>{const o=[...document.querySelectorAll('#org,#org2')].find(e=>e.offsetParent);o&&o.click()});await host.waitForTimeout(2000);
 // markdown preview with javascript: link
 await host.evaluate(P=>{const n=document.getElementById('notes');n.value='[click](javascript:window.__pwn=1) '+P;n.dispatchEvent(new Event('input'))},P);
 await host.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/preview/i.test(x.title||x.getAttribute('aria-label')||''));b&&b.click()});await host.waitForTimeout(500);
 // hover everything to trigger attribute payloads
 await host.evaluate(()=>document.querySelectorAll('*').forEach(e=>{try{e.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))}catch(x){}}));
 const r=await host.evaluate(()=>({pwn:window.__pwn||0,imgs:[...document.querySelectorAll('img[onerror]')].length,handlers:[...document.querySelectorAll('[onmouseover]')].length,jslinks:[...document.querySelectorAll('a[href^="javascript"]')].length,badStyle:[...document.querySelectorAll('[style*="javascript"]')].length,shownAsText:(document.body.innerText.match(/<img src=x/g)||[]).length}));
 console.log('RESULT',JSON.stringify(r));console.log('errors',errs.slice(0,5));
 await b.close();
})();
