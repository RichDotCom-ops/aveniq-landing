// The Share dialog: who has access and what they can do, invite links per role, and export.
// Roles: Owner (whoever started the live session), Editor, Commenter, Viewer.
import {modal,el} from './modal.js';
const ROLES=[['edit','Editor','Can change notes, sketch and plan'],['comment','Commenter','Can comment and chat, not edit'],['view','Viewer','Can only look']];
const NAME={edit:'Editor',comment:'Commenter',view:'Viewer'};
export function createShare(AQ,exp){
  const btn=AQ.$('#share-btn');
  const live=()=>AQ.hooks.liveApi||null;
  const sess=()=>live()&&live().session();
  function refreshLabel(){
    if(!btn)return;
    const s=sess(),n=s?live().count():0;
    btn.classList.toggle('is-live',!!s);
    btn.querySelector('span').textContent=s?('Share · '+n):'Share';
  }
  const init=n=>String(n||'?').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase()||'?';
  function copy(text,msg){
    const ok=()=>AQ.toast(msg);
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(ok,()=>fallback(text,msg));else fallback(text,msg);
  }
  function fallback(text,msg){
    // older phones: select a hidden field and copy, otherwise offer the system share sheet
    try{const t=el('textarea');t.value=text;t.setAttribute('readonly','');t.style.cssText='position:fixed;opacity:0;top:0';document.body.appendChild(t);t.select();const ok=document.execCommand&&document.execCommand('copy');t.remove();if(ok){AQ.toast(msg);return}}catch{}
    if(navigator.share){navigator.share({title:'Join me on Morrow',url:text}).catch(()=>{});return}
    AQ.toast('Copy this link: '+text);
  }
  function open(){
    if(document.querySelector('.mdl-back .shr'))return; // already open
    const body=el('div','mdl-b shr');
    const sec=(t,sub)=>{const s=el('section','mdl-s');s.append(el('h4','',t));if(sub)s.append(el('p','',sub));body.append(s);return s};
    const api=live(),S=api&&api.session();
    let timer=0;
    if(!api){sec('Share','Live sharing is not available right now.')}
    else if(!S){
      const a=sec('Invite people','Start a live session to get invite links. People who open a link join this canvas live: notes, sketch, plan, chat and calls.');
      const b=el('button','btn','Start sharing');b.onclick=()=>{api.start();d.close();setTimeout(open,250)};a.append(b);
    }else{
      const owner=S.isHost;
      // 1. people with access
      const pa=sec('People with access');
      const list=el('ul','shr-ppl');pa.append(list);
      const renderPeople=()=>{
        const w=AQ.hooks.liveWho&&AQ.hooks.liveWho();if(!w)return;
        if(list.contains(document.activeElement))return; // don't redraw while a menu is open
        list.textContent='';
        w.people.slice().sort((a,b)=>(b.host-a.host)||(b.me-a.me)||a.name.localeCompare(b.name)).forEach(p=>{
          const li=el('li','shr-p');const av=el('span','shr-av',init(p.name));av.style.background=p.color;
          const nm=el('div','shr-n');nm.append(el('b','',p.name+(p.me?' (you)':'')));nm.append(el('small','',p.host?'Owner':NAME[p.role]||''));
          li.append(av,nm);
          if(owner&&!p.me&&!p.host){
            const s=el('select','in shr-role');s.setAttribute('aria-label','Access for '+p.name);
            ROLES.forEach(([v,l])=>{const o=el('option','',l);o.value=v;if(v===p.role)o.selected=true;s.append(o)});
            const rm=el('option','','Remove access');rm.value='remove';s.append(rm);
            s.onchange=()=>{
              if(s.value==='remove'){
                if(!confirm('Remove '+p.name+'?\n\nThey are taken out right away. To make sure they cannot come back with the old link, use "Reset invite links" below.')){renderPeople();return}
                AQ.hooks.liveSetRole(p.id,'remove');AQ.toast(p.name+' was removed.');
              }else{AQ.hooks.liveSetRole(p.id,s.value);AQ.toast(p.name+' is now '+(NAME[s.value]||'').toLowerCase()+'.')}
              s.blur();setTimeout(renderPeople,250);
            };
            li.append(s);
          }else li.append(el('span','shr-tag',p.host?'Owner':NAME[p.role]||''));
          list.append(li);
        });
        if(w.people.length<2)list.append(el('li','shr-empty','Nobody else yet. Send an invite link below.'));
      };
      renderPeople();timer=setInterval(()=>{if(!document.body.contains(d.box)){clearInterval(timer);return}renderPeople()},2000);
      // 2. invite links
      const ia=sec('Invite links','Pick what people can do, then copy the link and send it.');
      const grid=el('div','shr-links');
      ROLES.forEach(([v,l,sub])=>{
        if(!owner&&v==='edit'&&S.mode!=='edit')return;
        if(!owner&&v==='comment'&&S.mode==='view')return;
        const row=el('div','shr-link');const t=el('div','');t.append(el('b','',l),el('small','',sub));
        const c=el('button','btn sm'+(v==='edit'?'':' ghost'),'Copy link');c.onclick=()=>copy(api.link(v==='edit'?'':v),l+' link copied. Send it to people you want to invite.');
        row.append(t,c);grid.append(row);
      });
      ia.append(grid);
      if(owner){
        const w=AQ.hooks.liveWho&&AQ.hooks.liveWho();
        const dr=el('label','shr-def');dr.append(el('span','','People joining from an editor link start as'));
        const s=el('select','in');ROLES.forEach(([v,l])=>{const o=el('option','',l);o.value=v;if(w&&w.def===v)o.selected=true;s.append(o)});
        s.onchange=()=>{AQ.hooks.liveSetDef(s.value);AQ.toast('New people join as '+NAME[s.value].toLowerCase()+'.')};
        dr.append(s);ia.append(dr);
        // 3. reset
        const ra=sec('Reset invite links','Makes all old links stop working and removes everyone. You get a new link to send to the people you want to keep.');
        const acts=el('div','acts');
        const rb=el('button','btn ghost sm danger','Reset links');
        rb.onclick=()=>{
          if(!confirm('Reset invite links?\n\nEveryone is removed and old links stop working. Your canvas stays as it is.'))return;
          api.leave();setTimeout(()=>{api.start();d.close();AQ.toast('New invite link ready. Old links no longer work.');setTimeout(open,300)},400);
        };
        const end=el('button','btn ghost sm','End session for everyone');end.onclick=()=>{api.leave();d.close()};
        acts.append(rb,end);ra.append(acts);
      }else{
        const la=sec('Your access','You are '+(S.mode==='view'?'a viewer':S.mode==='comment'?'a commenter':'an editor')+'. The owner controls who can do what.');
        const lv=el('button','btn ghost sm','Leave');lv.onclick=()=>{api.leave();d.close()};la.append(lv);
      }
      body.append(el('p','note shr-note','Links can\'t be guessed, but anyone you send one to can pass it on. Viewer and Commenter limits are enforced in the Morrow app.'));
    }
    const b=sec('Read-only plan link','A simple page with the finished plan. Works without an account.');
    const r=el('button','btn ghost sm','Copy plan link');r.onclick=()=>{AQ.$('#sl').click()};b.append(r);
    const c=sec('Export');const row=el('div','acts');
    [['Copy summary',()=>AQ.$('#cs').click()],['Markdown',exp.downloadMd],['Text',exp.downloadTxt],['Sketch image',exp.downloadPng],['Print / PDF',exp.print]].forEach(([t,f])=>{const x=el('button','btn ghost sm',t);x.onclick=f;row.append(x)});
    c.append(row);
    const d=modal('Share',body);
  }
  AQ.hooks.openShare=open;
  if(btn){btn.addEventListener('click',open);setInterval(refreshLabel,1500);refreshLabel()}
  return {open};
}
