// The floating call window: one tile per person, plus mic / camera / share / leave buttons.
const P={
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  micoff:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3M3 3l18 18"/>',
  cam:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>',
  camoff:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3zM3 3l18 18"/>',
  screen:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  float:'<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="12" y="12" width="7" height="6" rx="1"/>',
  split:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M13 4v16"/>',
  full:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  end:'<path d="M3 12c5-4 13-4 18 0l-2 3-4-1.5v-2.5a10 10 0 00-6 0v2.5L5 15z"/>'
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
  head.append(title,modes);
  const wide=()=>window.matchMedia('(min-width:901px)').matches;
  function setMode(m,fromFs){
    if(m==='split'&&!wide())m='full'; // phones have no room for two columns
    const wasFull=mode==='full';
    mode=m;try{sessionStorage.setItem(MODE_KEY,m)}catch{}
    apply();
    if(!fromFs){
      if(m==='full'&&box.requestFullscreen&&!document.fullscreenElement)box.requestFullscreen().catch(()=>{});
      else if(wasFull&&m!=='full'&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    }
  }
  function apply(){
    const on=!box.hidden;
    box.classList.remove('m-float','m-split','m-full');box.classList.add('m-'+mode);
    document.body.classList.toggle('call-split',on&&mode==='split');
    document.body.classList.toggle('call-full',on&&mode==='full');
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
  bar.append(mic,cam,share,end);box.append(head,grid,bar);document.body.appendChild(box);
  const tiles=new Map();
  function tile(id,name,color,muted){
    let t=tiles.get(id);if(t)return t;
    const root=el('div','tile'),v=document.createElement('video');v.autoplay=true;v.playsInline=true;v.muted=true;
    const av=el('div','av',(name||'?').trim().charAt(0).toUpperCase());av.style.background=color||'#16803c';
    const nm=el('span','nm',name||'Guest'),flag=el('span','fl');
    const au=document.createElement('audio');au.autoplay=true;if(muted)au.muted=true;
    root.append(v,au,av,nm,flag);grid.appendChild(root);
    root.title='Click to spotlight';root.onclick=()=>root.classList.toggle('spot');
    t={root,v,au,av,nm,flag};tiles.set(id,t);count();return t;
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
  function count(){title.textContent='Call · '+tiles.size}
  return {
    open(){box.hidden=false;apply();if(mode==='full'&&box.requestFullscreen&&!document.fullscreenElement)box.requestFullscreen().catch(()=>{})},
    close(){box.hidden=true;grid.textContent='';tiles.clear();count();apply();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})},
    isOpen:()=>!box.hidden,
    setLocal(id,name,color,stream){const t=tile(id,name+' (you)',color,true);if(stream&&t.v.srcObject!==stream)t.v.srcObject=stream},
    setStream(id,name,color,stream){const t=tile(id,name,color,false);if(t.v.srcObject!==stream)t.v.srcObject=stream;t.v.play&&t.v.play().catch(()=>{});
      const at=stream.getAudioTracks(),key=at.map(x=>x.id).join();
      if(at.length&&t.akey!==key){t.akey=key;t.au.srcObject=new MediaStream(at);t.au.volume=1;t.au.muted=false}
      if(at.length)playAudio(t)},
    setState(id,s){const t=tiles.get(id);if(!t)return;const show=!!(s.cam||s.share);t.root.classList.toggle('vid',show);t.root.classList.toggle('big',!!s.share);t.flag.textContent=s.share?'Sharing screen':(s.mic===false?'Muted':'')},
    drop(id){const t=tiles.get(id);if(t){t.root.remove();tiles.delete(id);count()}},
    buttons(s){mic.innerHTML=ico(s.mic?'mic':'micoff');cam.innerHTML=ico(s.cam?'cam':'camoff');mic.classList.toggle('off',!s.mic);cam.classList.toggle('on',s.cam);share.classList.toggle('on',s.share)}
  };
}
