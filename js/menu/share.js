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
    const a=sec('Edit together, live','Everyone with this link can edit notes, sketch and plan at the same time, chat and call.');
    if(!api)a.append(el('p','note','Live editing is not available right now.'));
    else if(!api.session()){const b=el('button','btn sm','Start live session');b.onclick=()=>{api.start();d.close();setTimeout(open,200)};a.append(b)}
    else{
      const inp=el('input','in');inp.readOnly=true;inp.value=api.link();inp.onfocus=()=>inp.select();
      const row=el('div','acts'),cp=el('button','btn sm','Copy link'),stop=el('button','btn ghost sm',api.session().isHost?'Stop session':'Leave');
      cp.onclick=()=>api.copy();stop.onclick=()=>{api.leave();d.close()};row.append(cp,stop);
      a.append(inp,row,el('p','note',api.count()+(api.count()===1?' person is':' people are')+' in this session.'));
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
