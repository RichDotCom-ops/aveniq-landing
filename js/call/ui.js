// The floating call window: one tile per person, plus mic / camera / share / leave buttons.
const P={
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  micoff:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3M3 3l18 18"/>',
  cam:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>',
  camoff:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3zM3 3l18 18"/>',
  screen:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  cc:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 10.5a2 2 0 100 3M17 10.5a2 2 0 100 3"/>',
  sum:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h5"/>',
  float:'<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="12" y="12" width="7" height="6" rx="1"/>',
  split:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M13 4v16"/>',
  full:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  end:'<path d="M3 12c5-4 13-4 18 0l-2 3-4-1.5v-2.5a10 10 0 00-6 0v2.5L5 15z"/>',
  min:'<path d="M6 15l6-6 6 6"/>',
  max:'<path d="M6 9l6 6 6-6"/>'
};
const ico=n=>`<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="#"/>${P[n]}</svg>`.replace('<use href="#"/>','');
export function createUI(AQ,api){
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const box=el('div','');box.id='call';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-label','Call');
  const head=el('div','call-h'),title=el('strong','','Call');
  const modes=el('div','call-m');
  const MODE_KEY='aq_callmode';let mode='float';
  try{const m=sessionStorage.getItem(MODE_KEY);if(m==='split'||m==='full')mode=m}catch{}
  const mbtn={};
  [['float','Floating window'],['split','Side by side with your canvas'],['full','Full screen']].forEach(([m,tip])=>{
    const b=el('button','cm');b.type='button';b.title=tip;b.setAttribute('aria-label',tip);b.innerHTML=ico(m);b.onclick=()=>setMode(m);mbtn[m]=b;modes.append(b);
  });
  const tools=el('div','call-m');
  const ccb=el('button','cm cc');ccb.type='button';ccb.title='Captions (CC)';ccb.setAttribute('aria-label','Captions');ccb.setAttribute('aria-pressed','false');ccb.innerHTML=ico('cc')+'<span>CC</span>';ccb.onclick=()=>api.toggleCaptions();
  const sumb=el('button','cm sm2');sumb.type='button';sumb.title='Summarize the call with AI and post it to the chat';sumb.setAttribute('aria-label','Summarize call');sumb.innerHTML=ico('sum')+'<span>Summarize</span>';sumb.onclick=()=>api.summarize();
  const chb=el('button','cm');chb.type='button';chb.title='Open the chat';chb.setAttribute('aria-label','Chat');chb.innerHTML='<svg class="i"><use href="#i-chat"/></svg><span>Chat</span>';
  chb.onclick=()=>{const b=document.getElementById('chat-btn');if(b)b.click()};
  tools.append(ccb,sumb,chb);
  // collapse: shrink the meeting to a small bar so the document gets the whole screen (the call keeps going)
  let mini=false;try{mini=sessionStorage.getItem('aq_callmini')==='1'}catch{}
  const minb=el('button','cm cmin');minb.type='button';
  const setMini=on=>{mini=on;try{sessionStorage.setItem('aq_callmini',on?'1':'0')}catch{}
apply()};
  minb.onclick=e=>{e.stopPropagation();setMini(!mini)};
  modes.append(minb);
  head.append(title,tools,modes);
  // tap the collapsed bar's title to open it again
  title.style.cursor='pointer';title.onclick=()=>{if(mini)setMini(false)};
  // resize: drag the panel's edge (side-by-side: left edge sets its width; floating: right edge)
  const grip=el('div','call-grip');grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');grip.setAttribute('aria-label','Resize the meeting panel');grip.tabIndex=0;grip.title='Drag to resize';
  const W_KEY='aq_callw',FW_KEY='aq_callfw';
  const clampW=w=>Math.round(Math.max(300,Math.min(w,window.innerWidth*.7)));
  const clampF=w=>Math.round(Math.max(280,Math.min(w,window.innerWidth-24)));
  function setW(w,save){
    if(mode==='split'){w=clampW(w);document.body.style.setProperty('--callw',w+'px');if(save)try{localStorage.setItem(W_KEY,w)}catch{}}
    else if(mode==='float'){w=clampF(w);box.style.setProperty('--callfw',w+'px');if(save)try{localStorage.setItem(FW_KEY,w)}catch{}}
  }
  function loadW(){
    let w=0,f=0;try{w=+localStorage.getItem(W_KEY)||0;f=+localStorage.getItem(FW_KEY)||0}catch{}
    if(w)document.body.style.setProperty('--callw',clampW(w)+'px');else document.body.style.removeProperty('--callw');
    if(f)box.style.setProperty('--callfw',clampF(f)+'px');
  }
  grip.addEventListener('pointerdown',e=>{
    if(mode==='full'||mini)return;e.preventDefault();grip.setPointerCapture(e.pointerId);box.classList.add('resizing');
    const r=box.getBoundingClientRect();
    const move=ev=>setW(mode==='split'?window.innerWidth-ev.clientX:ev.clientX-r.left,false);
    const up=ev=>{grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',up);grip.removeEventListener('pointercancel',up);box.classList.remove('resizing');setW(box.getBoundingClientRect().width,true);window.dispatchEvent(new Event('resize'))};
    grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',up);grip.addEventListener('pointercancel',up);
  });
  grip.addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();const w=box.getBoundingClientRect().width,d=e.key==='ArrowLeft'?40:-40;setW(mode==='split'?w+d:w-d,true)});
  grip.addEventListener('dblclick',()=>{try{localStorage.removeItem(mode==='split'?W_KEY:FW_KEY)}catch{}if(mode==='split')document.body.style.removeProperty('--callw');else box.style.removeProperty('--callfw')});
  const wide=()=>window.matchMedia('(min-width:901px)').matches;
  function setMode(m,fromFs){
    if(m==='split'&&!wide())m='full'; // phones have no room for two columns
    const wasFull=mode==='full';
    mode=m;try{sessionStorage.setItem(MODE_KEY,m)}catch{}
    if(mini&&!fromFs){mini=false;try{sessionStorage.setItem('aq_callmini','0')}catch{}}
    apply();
    if(!fromFs){
      if(m==='full'&&box.requestFullscreen&&!document.fullscreenElement)box.requestFullscreen().catch(()=>{});
      else if(wasFull&&m!=='full'&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    }
  }
  function apply(){
    const on=!box.hidden;
    box.classList.remove('m-float','m-split','m-full');box.classList.add('m-'+mode);
    box.classList.toggle('mini',mini);
    {minb.innerHTML=ico(mini?'max':'min');const tip=mini?'Expand the meeting panel':'Collapse the meeting panel';minb.title=tip;minb.setAttribute('aria-label',tip);minb.setAttribute('aria-expanded',mini?'false':'true')}
    document.body.classList.toggle('call-split',on&&mode==='split'&&!mini);
    document.body.classList.toggle('call-full',on&&mode==='full'&&!mini);
    document.body.classList.toggle('call-mini',on&&mini);
    if(on&&mini&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    Object.keys(mbtn).forEach(k=>{mbtn[k].classList.toggle('on',k===mode);mbtn[k].setAttribute('aria-pressed',k===mode?'true':'false')});
    mbtn.split.hidden=!wide();
  }
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&mode==='full'&&!box.hidden)setMode('float',true)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden&&mode==='full'&&!document.fullscreenElement)setMode('float',true)});
  window.addEventListener('resize',()=>{if(!box.hidden){if(mode==='split'&&!wide())setMode('full');else apply()}});
  const grid=el('div','call-g');
  const bar=el('div','call-b');
  const mk=(n,tip,fn)=>{const b=el('button','cb');b.title=tip;b.innerHTML=ico(n);b.onclick=fn;return b};
  const mic=mk('mic','Mute / unmute',()=>api.toggleMic()),cam=mk('cam','Camera on / off',()=>api.toggleCam());
  const share=mk('screen','Share your screen',()=>api.toggleShare()),end=mk('end','Leave the call',()=>api.leave());
  end.classList.add('end');
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia))share.hidden=true; // phones can't share their screen
  bar.append(mic,cam,share,end);const ccBox=el('div','call-cc');ccBox.setAttribute('aria-live','polite');ccBox.hidden=true;
  box.append(grip,head,grid,ccBox,bar);document.body.appendChild(box);
  loadW();
  const tiles=new Map();
  // captions: one line per speaker, fading after a few seconds of quiet
  const capLines=new Map();let ccShow=false;
  function setCaption(id,name,color,text,fin){
    if(!ccShow)return;
    let c=capLines.get(id);
    if(!c){const row=el('div','cl'),nm=el('b','',name),tx=el('span');nm.style.color=color||'#9be3b0';row.append(nm,tx);ccBox.appendChild(row);c={row,tx,t:0};capLines.set(id,c);
      while(capLines.size>3){const k=capLines.keys().next().value,o=capLines.get(k);o.row.remove();capLines.delete(k)}}
    c.tx.textContent=text;c.row.classList.toggle('int',!fin);ccBox.hidden=false;
    clearTimeout(c.t);c.t=setTimeout(()=>{c.row.remove();capLines.delete(id);if(!capLines.size)ccBox.hidden=true},fin?5500:9000);
  }
  function clearCaptions(){capLines.forEach(c=>{clearTimeout(c.t);c.row.remove()});capLines.clear();ccBox.hidden=true}
  function setCC(on){ccShow=on;ccb.classList.toggle('on',on);ccb.setAttribute('aria-pressed',on?'true':'false');if(!on)clearCaptions()}
  function summaryBusy(b){sumb.disabled=b;sumb.classList.toggle('busy',b);sumb.querySelector('span').textContent=b?'Summarizing…':'Summarize'}
  let offerEl=null;
  function offerSummary(yes,no){
    if(offerEl)offerEl.remove();
    const d=el('div','call-offer');d.setAttribute('role','alertdialog');
    d.append(el('p','','Call ended. Post an AI summary of it to the chat?'));
    const a=el('div','acts'),y=el('button','btn sm','Summarize'),n=el('button','btn ghost sm','No thanks');
    const done=f=>{d.remove();offerEl=null;f()};
    y.onclick=()=>done(yes);n.onclick=()=>done(no);a.append(y,n);d.append(a);document.body.appendChild(d);offerEl=d;
    setTimeout(()=>{if(offerEl===d)done(no)},45000);
  }
  function tile(id,name,color,muted){
    let t=tiles.get(id);if(t)return t;
    const root=el('div','tile'),v=document.createElement('video');v.autoplay=true;v.playsInline=true;v.muted=true;
    const av=el('div','av',(name||'?').trim().charAt(0).toUpperCase());av.style.background=color||'#16803c';
    const nm=el('span','nm',name||'Guest'),flag=el('span','fl'),conn=el('span','cn');conn.style.cssText='position:absolute;left:8px;top:8px;font:600 11px Inter,sans-serif;background:rgba(0,0,0,.6);color:#fff;border-radius:99px;padding:3px 8px;z-index:2';conn.hidden=true;
    const au=document.createElement('audio');au.autoplay=true;if(muted)au.muted=true;
    root.append(v,au,av,nm,flag,conn);grid.appendChild(root);
    root.title='Click to spotlight';root.onclick=()=>root.classList.toggle('spot');
    t={root,v,au,av,nm,flag,conn};tiles.set(id,t);count();return t;
  }
  const pending=new Set();
  const unlock=el('button','tap','Tap to turn on sound');unlock.type='button';unlock.hidden=true;
  unlock.style.cssText='position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:5;background:#16803c;color:#fff;border:0;border-radius:999px;padding:8px 16px;font:600 13px Inter,sans-serif;cursor:pointer';
  unlock.onclick=()=>{[...pending].forEach(playAudio)};
  box.appendChild(unlock);
  function playAudio(t){
    const p=t.au.play&&t.au.play();
    if(p&&p.then)p.then(()=>{pending.delete(t);unlock.hidden=!pending.size},()=>{pending.add(t);unlock.hidden=false});
  }
  function count(){title.textContent='Call · '+[...tiles.keys()].filter(k=>!String(k).endsWith('#s')).length}
  return {
    open(){box.hidden=false;loadW();apply();if(mode==='full'&&!mini&&box.requestFullscreen&&!document.fullscreenElement)box.requestFullscreen().catch(()=>{})},
    close(){box.hidden=true;grid.textContent='';tiles.clear();count();apply();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})},
    isOpen:()=>!box.hidden,
    setCaption,clearCaptions,setCC,summaryBusy,offerSummary,
    setLocal(id,name,color,stream){const t=tile(id,name+' (you)',color,true);if(stream&&t.v.srcObject!==stream)t.v.srcObject=stream},
    setStream(id,name,color,stream){const t=tile(id,name,color,false);if(t.v.srcObject!==stream)t.v.srcObject=stream;t.v.play&&t.v.play().catch(()=>{});
      const at=stream.getAudioTracks(),key=at.map(x=>x.id).join();
      if(at.length&&t.akey!==key){t.akey=key;t.au.srcObject=new MediaStream(at);t.au.volume=1;t.au.muted=false}
      if(at.length)playAudio(t)},
    setState(id,s){const t=tiles.get(id);if(!t)return;t.root.classList.toggle('vid',!!s.cam);t.root.classList.remove('big');t.flag.textContent=s.mic===false?'Muted':''},
    // a separate tile for someone's shared screen, so their camera stays visible next to it
    setScreen(id,name,color,stream){const k=id+'#s';if(!stream){const t=tiles.get(k);if(t){t.root.remove();tiles.delete(k);count()}return}
      const t=tile(k,name+' · screen',color,true);t.root.classList.add('vid','big','scr');t.flag.textContent='Sharing screen';if(t.v.srcObject!==stream){t.v.srcObject=stream;t.v.play&&t.v.play().catch(()=>{})}},
    setConn(id,st){const t=tiles.get(id);if(!t)return;const m={new:'Connecting…',connecting:'Connecting…',connected:'',disconnected:'Reconnecting…',failed:'Reconnecting…',relay:'Via Marrow'}[st]||'';t.conn.textContent=m;t.conn.hidden=!m},
    drop(id){[id,id+'#s'].forEach(k=>{const t=tiles.get(k);if(t){t.root.remove();tiles.delete(k)}});count()},
    buttons(s){mic.innerHTML=ico(s.mic?'mic':'micoff');cam.innerHTML=ico(s.cam?'cam':'camoff');mic.classList.toggle('off',!s.mic);cam.classList.toggle('on',s.cam);share.classList.toggle('on',s.share)}
  };
}
