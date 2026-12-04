// Menu bar (File, Edit, View, Insert, Tools, Help), like a document editor.
import {modal,el} from './modal.js';
export function createMenus(AQ,exp,share){
  const bar=AQ.$('#menubar');if(!bar)return;
  const click=sel=>()=>{const e=AQ.$(sel);if(e)e.click()};
  const tool=t=>click('.tb[data-t="'+t+'"]');
  const isLive=()=>!!(AQ.hooks.liveApi&&AQ.hooks.liveApi.session());
  function copyCanvas(){
    const c=AQ.state().cur,objs=JSON.parse(JSON.stringify(AQ.state().objs||[])).map(o=>{delete o.oid;return o});
    const t=AQ.$('#title').value,n=AQ.$('#notes').value,plan=c.plan?JSON.parse(JSON.stringify(c.plan)):null;
    AQ.newCanvas();const k=AQ.state().cur;
    k.title='Copy of '+(t||'Untitled canvas');k.notes=n;k.objs=objs;k.plan=plan;
    AQ.go('app','keep');AQ.toast('Made a copy. It is saved separately.');
  }
  function shortcuts(){
    const rows=[['Ctrl/Cmd + Enter','Organize the plan'],['Ctrl/Cmd + S','Save'],['Ctrl/Cmd + B / I / K','Bold, italic, link'],['Ctrl/Cmd + F','Find and replace'],['Ctrl/Cmd + Z','Undo in the sketch'],['1 to 6','Pen, box, circle, arrow, sticky note, eraser'],['F','Full screen sketch'],['Scroll','Move around the canvas'],['Ctrl/Cmd + scroll, or pinch','Zoom'],['Right-click drag, or Space + drag','Move around'],['Esc','Close dialogs and full screen']];
    const t=el('table','kbd');rows.forEach(([k,v])=>{const r=el('tr');r.append(el('td','',k),el('td','',v));t.appendChild(r)});
    const b=el('div','mdl-b');b.append(t);modal('Keyboard shortcuts',b);
  }
  function about(){const b=el('div','mdl-b');b.append(el('p','','Morrow is a shared workspace where teams think, communicate, and turn ideas into action, together.'));modal('About Morrow',b)}
  const M={
    File:[['New canvas',()=>AQ.go('app','new')],['Open from dashboard',()=>AQ.go('dash')],['Make a copy',copyCanvas],['Import PDF, Word, Markdown or text…',()=>AQ.hooks.importFile&&AQ.hooks.importFile()],['Version history…',()=>AQ.hooks.history&&AQ.hooks.history()],'-',['Share…',()=>share.open(),'',],'-',['Download as Markdown',exp.downloadMd],['Download as text',exp.downloadTxt],['Download sketch image',exp.downloadPng],['Print / Save as PDF',exp.print],'-',['Save',click('#save'),'Ctrl+S']],
    Edit:[['Undo sketch',click('#undo'),'Ctrl+Z'],['Clear all notes…',click('#nclr')],'-',['Bold',()=>AQ.hooks.fmtBold&&AQ.hooks.fmtBold(),'Ctrl+B'],['Italic',()=>AQ.hooks.fmtItalic&&AQ.hooks.fmtItalic(),'Ctrl+I'],['Link',()=>AQ.hooks.fmtLink&&AQ.hooks.fmtLink(),'Ctrl+K'],['Heading 1',()=>AQ.hooks.fmtH1&&AQ.hooks.fmtH1()],['Heading 2',()=>AQ.hooks.fmtH2&&AQ.hooks.fmtH2()],['Bulleted list',()=>AQ.hooks.fmtBullets&&AQ.hooks.fmtBullets()],['Numbered list',()=>AQ.hooks.fmtNumbers&&AQ.hooks.fmtNumbers()],['Quote',()=>AQ.hooks.fmtQuote&&AQ.hooks.fmtQuote()],'-',['Find and replace…',()=>AQ.hooks.find&&AQ.hooks.find(),'Ctrl+F'],'-',['Clear notes',click('#nclr')],['Clear sketch',click('#clr')]],
    View:[['Full screen sketch',click('#fs'),'F'],'-',['Zoom in',click('#zoom-in')],['Zoom out',click('#zoom-out')],['Reset zoom',click('#zoom-reset')],'-',['Page view (paper)',()=>AQ.hooks.pageToggle&&AQ.hooks.pageToggle()],['Show or hide outline',()=>AQ.hooks.outlineToggle&&AQ.hooks.outlineToggle()],['Larger text',()=>AQ.hooks.textSize&&AQ.hooks.textSize(1)],['Smaller text',()=>AQ.hooks.textSize&&AQ.hooks.textSize(-1)],'-',['Focus mode (hide notes and plan)',()=>{const on=AQ.$('#v-app').classList.toggle('ws-focus');AQ.toast(on?'Focus mode on':'Focus mode off');setTimeout(()=>AQ.draw(),50)}]],
    Insert:[['Comment on selection…',()=>AQ.hooks.commentSel&&AQ.hooks.commentSel()],'-',['Pen',tool('pen'),'1'],['Box',tool('box'),'2'],['Circle',tool('circ'),'3'],['Arrow',tool('arrow'),'4'],['Sticky note',tool('sticky'),'5'],['Eraser',tool('erase'),'6'],'-',['Template: Meeting sync',click('[data-tpl="sync"]')],['Template: Bug fix plan',click('[data-tpl="bug"]')],['Template: Project kickoff',click('[data-tpl="kick"]')]],
    Tools:[['Organize plan',click('#org'),'Ctrl+Enter'],['Auto-organize on or off',click('#auto')],['Ask AI to change the plan',()=>{const i=AQ.$('#refine-in');if(i)i.focus()}],'-',['Voice typing',click('#mic')],['Preview formatted text',()=>AQ.hooks.preview&&AQ.hooks.preview()],['Sound effects on or off',()=>AQ.hooks.soundToggle&&AQ.hooks.soundToggle()],['Start or leave a call',click('#call-btn'),'',()=>isLive()],['Open chat',click('#chat-btn'),'',()=>isLive()]],
    Help:[['Send feedback or report a bug',()=>AQ.hooks.feedback&&AQ.hooks.feedback()],['Keyboard shortcuts',shortcuts],['About Morrow',about]]
  };
  let openName=null,drop=null;
  const close=()=>{if(drop){drop.remove();drop=null}openName=null;bar.querySelectorAll('.mb.on').forEach(b=>b.classList.remove('on'))};
  function show(name,btn){
    close();openName=name;btn.classList.add('on');
    drop=el('div','mdrop');drop.setAttribute('role','menu');
    M[name].forEach(it=>{
      if(it==='-'){drop.append(el('hr'));return}
      const [label,fn,hint,en]=it,b=el('button','mi');b.setAttribute('role','menuitem');
      b.append(el('span','',label));if(hint)b.append(el('kbd','',hint));
      if(en&&!en()){b.disabled=true}
      b.onclick=()=>{close();fn()};drop.append(b);
    });
    document.body.appendChild(drop);
    const r=btn.getBoundingClientRect();drop.style.left=Math.min(r.left,innerWidth-drop.offsetWidth-8)+'px';drop.style.top=(r.bottom+2)+'px';
  }
  Object.keys(M).forEach(name=>{
    const b=el('button','mb',name);b.setAttribute('role','menuitem');
    b.onclick=e=>{e.stopPropagation();openName===name?close():show(name,b)};
    b.onmouseenter=()=>{if(openName&&openName!==name)show(name,b)};
    bar.appendChild(b);
  });
  document.addEventListener('click',e=>{if(drop&&!drop.contains(e.target))close()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
}
