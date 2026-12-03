// Page layout: font/size choices, headings outline, word count, paper-style page view.
const AQ=window.AQ;
const FONTS={Inter:'Inter,system-ui,sans-serif','Plus Jakarta':'"Plus Jakarta Sans",Inter,sans-serif',Serif:'Georgia,"Times New Roman",serif',Mono:'ui-monospace,Menlo,Consolas,monospace',Handwriting:'"Segoe Print","Bradley Hand",cursive'};
const SIZES=[13,14,15,16,18,20,22,24];
const KEY='aq_page';
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return{}}};
const save=p=>{try{localStorage.setItem(KEY,JSON.stringify(p))}catch(e){}};
function init(){
  const notes=document.getElementById('notes'),tpls=document.getElementById('tpls'),app=document.getElementById('v-app');
  if(!notes||!tpls||!app||notes.dataset.pg)return;
  notes.dataset.pg='1';
  const zone=notes.parentNode;
  const prefs=Object.assign({font:'Inter',size:15,outline:false,page:false},load());
  const mk=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const bar=mk('div','pgbar');
  const fs=mk('select','pgsel');fs.title='Font';fs.setAttribute('aria-label','Font');
  Object.keys(FONTS).forEach(k=>{const o=mk('option',null,k);o.value=k;fs.appendChild(o)});
  const ss=mk('select','pgsel');ss.title='Text size';ss.setAttribute('aria-label','Text size');
  SIZES.forEach(n=>{const o=mk('option',null,n+' px');o.value=n;ss.appendChild(o)});
  const ob=mk('button','chip','Outline'),pb=mk('button','chip','Page view');
  ob.type=pb.type='button';
  bar.append(fs,ss,ob,pb);
  zone.insertBefore(bar,tpls);
  const wrap=mk('div','pgwrap'),side=mk('aside','outline');side.id='outline';
  zone.insertBefore(wrap,notes);wrap.append(side,notes);
  const wc=mk('div','wc');zone.appendChild(wc);
  const words=s=>(s.trim().match(/\S+/g)||[]).length;
  function count(){
    const v=notes.value,a=notes.selectionStart,b=notes.selectionEnd,w=words(v);
    let t=w+(w===1?' word':' words')+' · '+v.length+' characters · '+Math.max(w?1:0,Math.round(w/200))+' min read';
    if(b>a)t+=' · '+words(v.slice(a,b))+' selected';
    wc.textContent=t;
  }
  function outline(){
    side.textContent='';
    side.appendChild(mk('h4',null,'Outline'));
    let n=0,pos=0;
    notes.value.split('\n').forEach(line=>{
      const m=/^(#{1,3})\s+(.+?)\s*$/.exec(line);
      if(m){n++;const b=mk('button','ol l'+m[1].length,m[2]);b.type='button';const at=pos,len=line.length;
        b.onclick=()=>{notes.focus();notes.setSelectionRange(at,at+len);const lh=parseFloat(getComputedStyle(notes).lineHeight)||22;notes.scrollTop=Math.max(0,notes.value.slice(0,at).split('\n').length-2)*lh;side.classList.remove('open')};
        side.appendChild(b)}
      pos+=line.length+1;
    });
    if(!n)side.appendChild(mk('p','empty muted','Start a line with # or ## to build an outline.'));
  }
  function apply(){
    notes.style.fontFamily=FONTS[prefs.font]||FONTS.Inter;notes.style.fontSize=prefs.size+'px';
    fs.value=prefs.font;ss.value=prefs.size;
    side.classList.toggle('show',!!prefs.outline);ob.classList.toggle('on',!!prefs.outline);
    app.classList.toggle('ws-doc',!!prefs.page);pb.classList.toggle('on',!!prefs.page);
    save(prefs);setTimeout(()=>AQ.draw&&AQ.draw(),50);
  }
  fs.onchange=()=>{prefs.font=fs.value;apply()};
  ss.onchange=()=>{prefs.size=+ss.value;apply()};
  ob.onclick=()=>{prefs.outline=!prefs.outline;apply();outline()};
  pb.onclick=()=>{prefs.page=!prefs.page;apply()};
  let t;const later=()=>{clearTimeout(t);t=setTimeout(()=>{count();outline()},120)};
  notes.addEventListener('input',later);
  ['select','keyup','mouseup'].forEach(e=>notes.addEventListener(e,count));
  // Notes are also set from code (open, templates, live edits): watch the value cheaply.
  let last=notes.value;setInterval(()=>{if(notes.value!==last){last=notes.value;later()}},600);
  AQ.hooks=AQ.hooks||{};
  AQ.hooks.pageToggle=()=>pb.click();
  AQ.hooks.pageSet=on=>{if(!!prefs.page!==!!on){prefs.page=!!on;apply()}};
  AQ.hooks.outlineToggle=()=>ob.click();
  AQ.hooks.textSize=d=>{const i=Math.max(0,Math.min(SIZES.length-1,SIZES.indexOf(prefs.size)+d));prefs.size=SIZES[i];apply()};
  apply();count();outline();
}
if(AQ)init();
