// The Share dialog: live editing link, read-only link, export. (Like Google Docs, one clear place to share.)
import {modal,el} from './modal.js';
export function createShare(AQ,exp){
  const btn=AQ.$('#share-btn');
  const live=()=>AQ.hooks.liveApi||null;
  const sess=()=>live()&&live().session();
  function refreshLabel(){
    if(!btn)return;
    const s=sess(),n=s?live().count():0;
    btn.classList.toggle('is-live',!!s);
    btn.querySelector('span').textContent=s?('Share · '+n+' live'):'Share';
  }
  function open(){
    const body=el('div','mdl-b');
    const sec=(t,sub)=>{const s=el('section','mdl-s');s.append(el('h4','',t));if(sub)s.append(el('p','',sub));body.append(s);return s};
    const api=live();
    const a=sec('Edit together, live','Choose what people can do, then copy the link. Edit links let everyone change notes, sketch and plan, chat and call.');
    if(!api)a.append(el('p','note','Live editing is not available right now.'));
    else if(!api.session()){const b=el('button','btn sm','Start live session');b.onclick=()=>{api.start();d.close();setTimeout(open,200)};a.append(b)}
    else{
      const perm=el('select','in');[['','Anyone with the link can edit'],['comment','Anyone with the link can comment'],['view','Anyone with the link can only view']].forEach(([v,t])=>{const o=el('option','',t);o.value=v;perm.append(o)});
      const inp=el('input','in');inp.readOnly=true;inp.value=api.link('');inp.onfocus=()=>inp.select();perm.onchange=()=>{inp.value=api.link(perm.value)};
      const row=el('div','acts'),cp=el('button','btn sm','Copy link'),stop=el('button','btn ghost sm',api.session().isHost?'Stop session':'Leave');
      cp.onclick=()=>api.copy(perm.value);stop.onclick=()=>{api.leave();d.close()};row.append(cp,stop);
      a.append(perm,inp,row,el('p','note','View-only and comment-only are enforced by the Morrow app on their screen. For stronger control, share the edit link only with people you trust.'),el('p','note',api.count()+(api.count()===1?' person is':' people are')+' in this session.'));
    }
    const b=sec('Read-only link','Share the finished plan. People can read it but not change it.');
    const r=el('button','btn ghost sm','Copy read-only link');r.onclick=()=>{AQ.$('#sl').click()};b.append(r);
    const c=sec('Export');const row=el('div','acts');
    [['Copy summary',()=>AQ.$('#cs').click()],['Markdown',exp.downloadMd],['Text',exp.downloadTxt],['Sketch image',exp.downloadPng],['Print / PDF',exp.print]].forEach(([t,f])=>{const x=el('button','btn ghost sm',t);x.onclick=f;row.append(x)});
    c.append(row);
    const d=modal('Share',body);
  }
  if(btn){btn.addEventListener('click',open);setInterval(refreshLabel,1500);refreshLabel()}
  return {open};
}
