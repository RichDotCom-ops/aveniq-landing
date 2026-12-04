// Formatting toolbar (Markdown under the hood), preview, find and replace, import, version history.
import {render} from './md.js';
import {fileToMarkdown} from './importer.js';
import {createHistory} from './history.js';
import {modal,el} from '../menu/modal.js';
const AQ=window.AQ;
const NS='http://www.w3.org/2000/svg';
const P={
  b:'M7 5h6a3.5 3.5 0 010 7H7zM7 12h7a3.5 3.5 0 010 7H7z',
  i:'M10 5h8M6 19h8M14 5l-4 14',
  h1:'M4 5v14M4 12h8M12 5v14M17 9l3-2v12',
  h2:'M4 5v14M4 12h8M12 5v14M16 10a2.5 2.5 0 015 0c0 2-5 4-5 7h5',
  ul:'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  ol:'M10 6h10M10 12h10M10 18h10M4 5l1.5-1v4M4 14h3l-3 4h3',
  quote:'M5 8h5v5a4 4 0 01-4 4M14 8h5v5a4 4 0 01-4 4',
  link:'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  find:'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  imp:'M12 3v12M7 10l5 5 5-5M4 20h16',
  hist:'M3 12a9 9 0 109-9 9 9 0 00-7 3.5M3 4v4h4M12 8v5l3 2'
};
const icon=(n)=>{const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.9');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('class','fi');const p=document.createElementNS(NS,'path');p.setAttribute('d',P[n]);s.appendChild(p);return s};
function init(){
  const notes=document.getElementById('notes'),zone=notes&&notes.closest('.z'),pg=zone&&zone.querySelector('.pgbar');
  if(!notes||!zone||!pg||notes.dataset.fmt)return;notes.dataset.fmt='1';
  const hist=createHistory(AQ);
  const changed=()=>notes.dispatchEvent(new Event('input',{bubbles:true}));
  const mkb=(name,title,fn,ic)=>{const b=document.createElement('button');b.type='button';b.className='fb';b.title=title;b.setAttribute('aria-label',title);b.appendChild(icon(ic||name));b.onmousedown=e=>e.preventDefault();b.onclick=fn;return b};
  // ---- editing helpers ----
  function wrap(m){
    const a=notes.selectionStart,b=notes.selectionEnd,sel=notes.value.slice(a,b);
    if(sel&&sel.startsWith(m)&&sel.endsWith(m)&&sel.length>=2*m.length){notes.setRangeText(sel.slice(m.length,-m.length),a,b,'select')}
    else if(sel){notes.setRangeText(m+sel+m,a,b,'select')}
    else{notes.setRangeText(m+m,a,b,'end');notes.setSelectionRange(a+m.length,a+m.length)}
    notes.focus();changed();
  }
  function lines(fn){
    const v=notes.value;let a=notes.selectionStart,b=notes.selectionEnd;
    const s=v.lastIndexOf('\n',a-1)+1;let e=v.indexOf('\n',b);if(e<0)e=v.length;
    const block=v.slice(s,e).split('\n').map(fn).join('\n');
    notes.setRangeText(block,s,e,'select');notes.focus();changed();
  }
  const heading=n=>lines(l=>{const m=/^#{1,3}\s+/.exec(l),cur=m?m[0].trim().length:0;const t=l.replace(/^#{1,3}\s+/,'');return cur===n?t:'#'.repeat(n)+' '+t});
  const bullet=()=>lines(l=>/^\s*[-*]\s+/.test(l)?l.replace(/^(\s*)[-*]\s+/,'$1'):'- '+l.replace(/^\s*\d+[.)]\s+/,''));
  const numbered=()=>{let k=0;lines(l=>{k++;return /^\s*\d+[.)]\s+/.test(l)?l.replace(/^(\s*)\d+[.)]\s+/,'$1'):k+'. '+l.replace(/^\s*[-*]\s+/,'')})};
  const quote=()=>lines(l=>/^>\s?/.test(l)?l.replace(/^>\s?/,''):'> '+l);
  function link(){
    const a=notes.selectionStart,b=notes.selectionEnd,sel=notes.value.slice(a,b)||'link text';
    const txt='['+sel+'](https://)';notes.setRangeText(txt,a,b,'end');
    notes.setSelectionRange(a+sel.length+3,a+sel.length+11);notes.focus();changed();
  }
  // ---- preview ----
  const prev=el('div','mdprev');prev.hidden=true;notes.parentNode.insertBefore(prev,notes.nextSibling);
  let previewing=false;
  function setPreview(on){
    previewing=on;prev.hidden=!on;notes.style.visibility=on?'hidden':'';notes.style.position=on?'absolute':'';
    if(on){prev.innerHTML=render(notes.value);prev.style.fontFamily=notes.style.fontFamily;prev.style.fontSize=notes.style.fontSize}
    eye.classList.toggle('on',on);
  }
  // ---- find and replace ----
  const fr=el('div','frbar');fr.hidden=true;
  const fi=el('input','fin');fi.placeholder='Find';fi.setAttribute('aria-label','Find');
  const ri=el('input','fin');ri.placeholder='Replace with';ri.setAttribute('aria-label','Replace with');
  const cnt=el('span','frc','');
  const cs=el('label','frcase');const cb=document.createElement('input');cb.type='checkbox';cs.append(cb,document.createTextNode(' Aa'));cs.title='Match case';
  const mkt=(t,fn)=>{const b=el('button','chip',t);b.type='button';b.onclick=fn;return b};
  let pos=0;
  const hits=()=>{const q=fi.value;if(!q)return[];const v=cb.checked?notes.value:notes.value.toLowerCase(),n=cb.checked?q:q.toLowerCase(),out=[];let i=0;while(out.length<5000&&(i=v.indexOf(n,i))>=0){out.push(i);i+=Math.max(1,n.length)}return out};
  function show(dir){
    const h=hits();cnt.textContent=fi.value?(h.length?h.length+' found':'No matches'):'';
    if(!h.length)return;
    let k=h.findIndex(x=>dir>0?x>=pos:x<pos);if(dir<0){k=-1;for(let j=h.length-1;j>=0;j--)if(h[j]<pos){k=j;break}}
    if(k<0)k=dir>0?0:h.length-1;
    const s=h[k];pos=dir>0?s+1:s;
    const keep=document.activeElement;notes.focus();notes.setSelectionRange(s,s+fi.value.length);
    const lh=parseFloat(getComputedStyle(notes).lineHeight)||22,ln=notes.value.slice(0,s).split('\n').length;
    notes.scrollTop=Math.max(0,(ln-3)*lh);if(keep===fi||keep===ri)keep.focus();
  }
  function replaceOne(){
    const q=fi.value;if(!q)return;
    const a=notes.selectionStart,b=notes.selectionEnd,sel=notes.value.slice(a,b);
    if(sel&&(cb.checked?sel===q:sel.toLowerCase()===q.toLowerCase())){notes.setRangeText(ri.value,a,b,'end');changed();pos=a+ri.value.length}
    show(1);
  }
  function replaceAll(){
    const h=hits();if(!h.length)return;hist.snap('Before replace all',true);
    let v=notes.value,out='',last=0;h.forEach(i=>{out+=v.slice(last,i)+ri.value;last=i+fi.value.length});out+=v.slice(last);
    notes.value=out;changed();AQ.toast('Replaced '+h.length);cnt.textContent='';
  }
  fi.oninput=()=>{pos=0;show(1)};
  fi.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();show(e.shiftKey?-1:1)}if(e.key==='Escape')closeFind()};
  ri.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();replaceOne()}if(e.key==='Escape')closeFind()};
  fr.append(fi,ri,cs,mkt('Prev',()=>show(-1)),mkt('Next',()=>show(1)),mkt('Replace',replaceOne),mkt('All',replaceAll),cnt);
  const xb=mkt('Close',closeFind);fr.appendChild(xb);
  function openFind(){setPreview(false);fr.hidden=false;const s=notes.value.slice(notes.selectionStart,notes.selectionEnd);if(s&&s.length<80&&!s.includes('\n'))fi.value=s;fi.focus();fi.select();if(fi.value)show(1)}
  function closeFind(){fr.hidden=true;notes.focus()}
  // ---- import ----
  const file=document.createElement('input');file.type='file';file.accept='.md,.markdown,.txt,.docx,.pdf';file.hidden=true;
  file.onchange=async()=>{
    const f=file.files[0];file.value='';if(!f)return;
    try{
      const text=await fileToMarkdown(f);
      if(!text.trim()){AQ.toast('That file has no text.');return}
      hist.snap('Before import',true);
      const had=notes.value.trim();
      notes.value=had?notes.value.replace(/\s+$/,'')+'\n\n'+text:text;
      if(!AQ.$('#title').value.trim()){AQ.$('#title').value=f.name.replace(/\.[^.]+$/,'').slice(0,60);AQ.$('#title').dispatchEvent(new Event('input',{bubbles:true}))}
      changed();AQ.toast(had?'Imported and added to the end':'Imported');
    }catch(e){AQ.toast(e&&e.message?e.message:'Could not import that file.')}
  };
  // ---- version history ----
  function openHistory(){
    hist.snap('Manual',false);
    const body=el('div','mdl-b'),list=hist.list();
    if(!list.length)body.appendChild(el('p','empty','No earlier versions yet. Marrow keeps one every few minutes while you write, and when you save.'));
    list.forEach((s,i)=>{
      const row=el('div','hrow'),info=el('div','hinfo');
      info.append(el('strong','',new Date(s.t).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' · '+s.label),el('span','',hist.words(s.notes)+' words'),el('em','',(s.notes.replace(/\s+/g,' ').slice(0,90))||'(empty)'));
      const r=el('button','btn sm ghost','Restore');r.type='button';
      r.onclick=()=>{if(hist.restore(i)){m.close();AQ.toast('Version restored. Your previous text is saved in history too.')}};
      row.append(info,r);body.appendChild(row);
    });
    body.appendChild(el('p','empty','Versions are kept on this device.'));
    const m=modal('Version history',body);
  }
  // ---- toolbar ----
  const bar=el('div','pgbar fmtbar');bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','Formatting');
  const eye=mkb('eye','Preview formatted text',()=>setPreview(!previewing));
  bar.append(
    mkb('b','Bold (Ctrl+B)',()=>wrap('**')),mkb('i','Italic (Ctrl+I)',()=>wrap('*')),
    mkb('h1','Heading 1',()=>heading(1)),mkb('h2','Heading 2',()=>heading(2)),
    mkb('ul','Bulleted list',bullet),mkb('ol','Numbered list',numbered),mkb('quote','Quote',quote),mkb('link','Link (Ctrl+K)',link),
    eye,mkb('find','Find and replace (Ctrl+F)',openFind),mkb('imp','Import a file',()=>file.click()),mkb('hist','Version history',openHistory)
  );
  zone.insertBefore(bar,pg);zone.insertBefore(fr,pg);zone.appendChild(file);
  // one toolbar like a word processor: voice typing first, then formatting, then font / size / outline / page
  const zh=zone.querySelector('.zh');
  if(zh){const ms=['mic-status','mic','micstop'].map(i=>document.getElementById(i)).filter(Boolean);
    const g=el('span','tgrp tmic');ms.forEach(m=>g.append(m));bar.insertBefore(g,bar.firstChild);bar.insertBefore(el('span','tsep'),g.nextSibling);
    zh.classList.add('zh-moved')}
  if(pg){bar.append(el('span','tsep'));const g=el('span','tgrp tpg');while(pg.firstChild)g.append(pg.firstChild);bar.append(g);pg.hidden=true;pg.classList.add('pg-moved')}
  // ---- keys ----
  notes.addEventListener('keydown',e=>{
    const m=e.ctrlKey||e.metaKey;if(!m)return;const k=e.key.toLowerCase();
    if(k==='b'){e.preventDefault();wrap('**')}else if(k==='i'){e.preventDefault();wrap('*')}else if(k==='k'){e.preventDefault();link()}
    else if(k==='f'||k==='h'){e.preventDefault();openFind()}
  });
  notes.addEventListener('input',()=>{if(previewing)prev.innerHTML=render(notes.value)});
  // ---- automatic snapshots ----
  let lastSnap=Date.now();
  setInterval(()=>{if(Date.now()-lastSnap>180000){lastSnap=Date.now();hist.snap('Auto',false)}},30000);
  const sv=document.getElementById('save');if(sv)sv.addEventListener('click',()=>{hist.snap('Saved',false)});
  window.addEventListener('beforeunload',()=>{try{hist.snap('Auto',false)}catch(e){}});
  AQ.hooks=AQ.hooks||{};
  Object.assign(AQ.hooks,{find:openFind,importFile:()=>file.click(),history:openHistory,preview:()=>setPreview(!previewing),fmtBold:()=>wrap('**'),fmtItalic:()=>wrap('*'),fmtLink:link,fmtH1:()=>heading(1),fmtH2:()=>heading(2),fmtBullets:bullet,fmtNumbers:numbered,fmtQuote:quote});
}
if(AQ)init();
