// The "Live" button and its small popover (start / copy link / stop).
export function createUI(AQ,api){
  const btn=AQ.$('#live'),label=AQ.$('#live-t');
  if(!btn)return {render(){}};
  const pop=document.createElement('div');
  pop.id='live-pop';pop.className='lpop';pop.hidden=true;pop.setAttribute('role','dialog');
  document.body.appendChild(pop);
  const el=(tag,props,text)=>{const e=document.createElement(tag);if(props)Object.assign(e,props);if(text)e.textContent=text;return e};
  function place(){const r=btn.getBoundingClientRect();pop.style.top=(r.bottom+8)+'px';pop.style.right=Math.max(8,innerWidth-r.right)+'px'}
  function build(){
    const s=api.session();pop.textContent='';
    if(!s){
      pop.append(el('h4',null,'Edit together, live'),
        el('p',null,'Start a live session and send the link. Everyone who opens it sees your notes, sketch and plan change in real time, and can edit too.'));
      const go=el('button',{className:'btn sm'},'Start live session');
      go.onclick=()=>{api.start();pop.hidden=true};
      pop.append(go);
      return;
    }
    const n=api.count();
    pop.append(el('h4',null,'Live now'),el('p',null,n>1?(n+' people are here.'):'Just you so far. Send the link to invite someone.'));
    const link=el('input',{className:'in',readOnly:true,value:api.link()});
    link.onfocus=()=>link.select();
    const row=el('div',{className:'acts'});
    const cp=el('button',{className:'btn sm'},'Copy link');cp.onclick=()=>api.copy();
    const stop=el('button',{className:'btn ghost sm'},s.isHost?'Stop session':'Leave');stop.onclick=()=>{api.leave();pop.hidden=true};
    row.append(cp,stop);pop.append(link,row);
    if(s.isHost)pop.append(el('p',{className:'note'},'Anyone with this link can edit while the session is on. Stopping removes your link.'));
  }
  btn.addEventListener('click',e=>{e.stopPropagation();pop.hidden=!pop.hidden;if(!pop.hidden){build();place()}});
  document.addEventListener('click',e=>{if(!pop.hidden&&!pop.contains(e.target)&&!btn.contains(e.target))pop.hidden=true});
  addEventListener('resize',()=>{if(!pop.hidden)place()});
  return {
    render(){
      const s=api.session();
      btn.classList.toggle('live-on',!!s);
      label.textContent=s?('Live · '+api.count()):'Live';
      if(!pop.hidden)build();
    }
  };
}
