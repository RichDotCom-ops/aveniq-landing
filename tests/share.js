// Sharing permissions: roles, remove access, reset links, fake 'host ended' from a guest is ignored.
// NODE_PATH=$(npm root -g) node tests/share.js (needs local server on :8099)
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
 const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:1200,height:800}});
 const errs=[];const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(x?' '+x:''));
 const mkPage=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.addInitScript(FAKE);await p.addInitScript(()=>{try{localStorage.setItem('aq_tour_done2','1')}catch(e){};window.confirm=()=>true});return p};
 const host=await mkPage();
 await host.goto('http://localhost:8099/index.html',{waitUntil:'load'});await host.waitForTimeout(1200);
 await host.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Essential only/.test(x.textContent));b&&b.click();me={id:'h1',email:'h@x.y',name:'Hassen'};go('app','new');});
 await host.waitForTimeout(400);await host.evaluate(()=>AQ.hooks.liveApi.start());await host.waitForTimeout(800);
 const room=await host.evaluate(()=>AQ.hooks.liveApi.session().room);
 const join=async(url)=>{const g=await mkPage();await g.addInitScript(()=>{try{localStorage.clear();localStorage.setItem('aq_tour_done2','1')}catch(e){};window.confirm=()=>true});await g.goto(url,{waitUntil:'load'});await g.waitForTimeout(2500);return g};
 const g1=await join('http://localhost:8099/index.html?live='+room);
 const g2=await join('http://localhost:8099/index.html?live='+room+'&m=view');
 const who=await host.evaluate(()=>AQ.hooks.liveWho());
 ok('host sees 3 people',who.people.length===3,JSON.stringify(who.people.map(p=>p.name+':'+(p.host?'owner':p.role))));
 ok('viewer link joins as viewer',await g2.evaluate(()=>AQ.hooks.liveApi.session().mode)==='view');
 ok('viewer cannot type',await g2.evaluate(()=>document.getElementById('notes').readOnly));
 // share dialog shows people and per-role links
 await host.evaluate(()=>document.getElementById('share-btn').click());await host.waitForTimeout(400);
 const dlg=await host.evaluate(()=>({ppl:document.querySelectorAll('.shr-p').length,links:document.querySelectorAll('.shr-link').length,roles:document.querySelectorAll('.shr-role').length}));
 ok('share dialog: people + 3 invite links + role menus',dlg.ppl===3&&dlg.links===3&&dlg.roles===2,JSON.stringify(dlg));
 // change g1 to commenter from the dialog
 const g1id=await g1.evaluate(()=>AQ.hooks.liveApi.session().key);
 await host.evaluate(id=>{const s=[...document.querySelectorAll('.shr-role')].find(x=>x.getAttribute('aria-label').includes(''));const sel=[...document.querySelectorAll('.shr-p')].find(li=>li.querySelector('select')&&AQ.hooks.liveWho().people.find(p=>p.id===id&&li.textContent.includes(p.name))).querySelector('select');sel.value='comment';sel.dispatchEvent(new Event('change'))},g1id);
 await host.waitForTimeout(800);
 ok('editor changed to commenter',await g1.evaluate(()=>AQ.hooks.liveApi.session().mode)==='comment');
 // guest pretends the host ended the session
 await g1.evaluate(()=>AQ.hooks.liveSend('bye',{host:true}));await host.waitForTimeout(600);
 ok('fake "host ended" from a guest is ignored',await g2.evaluate(()=>!!AQ.hooks.liveApi.session()));
 // remove g1
 await host.evaluate(id=>AQ.hooks.liveSetRole(id,'remove'),g1id);await host.waitForTimeout(800);
 ok('removed person is taken out',await g1.evaluate(()=>!AQ.hooks.liveApi.session()));
 // reset links
 await host.evaluate(()=>{document.querySelectorAll('.mdl-back').forEach(x=>x.remove());document.getElementById('share-btn').click()});await host.waitForTimeout(300);
 await host.evaluate(()=>[...document.querySelectorAll('.shr button')].find(x=>/Reset links/.test(x.textContent)).click());await host.waitForTimeout(1500);
 const room2=await host.evaluate(()=>AQ.hooks.liveApi.session()&&AQ.hooks.liveApi.session().room);
 ok('reset gives a new room',room2&&room2!==room);
 ok('everyone else removed by reset',await g2.evaluate(()=>!AQ.hooks.liveApi.session()));
 const g3=await join('http://localhost:8099/index.html?live='+room);
 ok('old link no longer reaches the owner',(await host.evaluate(()=>AQ.hooks.liveWho().people.length))===1);
 // call button visible without a live session
 const g4=await mkPage();await g4.goto('http://localhost:8099/index.html');await g4.waitForTimeout(800);await g4.evaluate(()=>{me={id:'x',email:'x@x.y',name:'Sam'};go('app','new')});await g4.waitForTimeout(500);
 ok('call button visible before any session',await g4.evaluate(()=>{const c=document.getElementById('call-btn');return !c.hidden&&c.offsetParent!==null}));
 console.log('errors',errs);await b.close();
})();
