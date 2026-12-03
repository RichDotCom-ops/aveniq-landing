// "Who is here": everyone in the session, and for the host a role for each person.
export function createWho(AQ){
  const box=document.getElementById('presence');if(!box)return;
  const pop=document.createElement('div');pop.className='whop';pop.hidden=true;pop.setAttribute('role','dialog');pop.setAttribute('aria-label','People in this session');
  document.body.appendChild(pop);
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const LAB={edit:'Can edit',comment:'Can comment',view:'View only'};
  const init=n=>String(n||'?').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase()||'?';
  function sel(val,opts,onch){
    const s=el('select','whosel');opts.forEach(([v,l])=>{const o=el('option',null,l);o.value=v;if(v===val)o.selected=true;s.appendChild(o)});
    s.onchange=()=>onch(s.value);return s;
  }
  function build(){
    const w=AQ.hooks.liveWho&&AQ.hooks.liveWho();pop.textContent='';
    if(!w){pop.append(el('p','whon','Start a live session to see who is here and choose what each person can do.'));return}
    const head=el('div','whoh');head.append(el('b',null,'People here'),el('span','whoc',String(w.people.length)));
    const x=el('button','ib');x.type='button';x.setAttribute('aria-label','Close');x.innerHTML='<svg class="i"><use href="#i-close"/></svg>';x.onclick=()=>{pop.hidden=true};head.append(x);
    pop.append(head);
    const ul=el('ul','whol');
    w.people.slice().sort((a,b)=>(b.host-a.host)||(b.me-a.me)||a.name.localeCompare(b.name)).forEach(p=>{
      const li=el('li','whor');
      const av=el('span','whoav',init(p.name));av.style.background=p.color;
      const nm=el('div','whon2');const n=el('b',null,p.name);nm.append(n);
      const tags=el('span','whot');
      if(p.me)tags.append(el('i',null,'You'));if(p.host)tags.append(el('i','h','Host'));
      nm.append(tags);
      li.append(av,nm);
      if(w.isHost&&!p.me&&!p.host){
        li.append(sel(p.role,[['edit','Can edit'],['comment','Can comment'],['view','View only'],['remove','Remove']],v=>{
          if(v==='remove'&&!confirm('Remove '+p.name+' from this session?\n\nThey can rejoin with the link. To lock people out, stop the session and start a new one.')){build();return}
          AQ.hooks.liveSetRole(p.id,v);if(v==='remove')setTimeout(build,200)
        }));
      }else li.append(el('span','whorole',p.host?'Admin':LAB[p.role]||''));
      ul.append(li);
    });
    pop.append(ul);
    if(w.isHost){
      const d=el('div','whod');d.append(el('span',null,'New people can'));
      d.append(sel(w.def,[['edit','Edit'],['comment','Comment only'],['view','View only']],v=>AQ.hooks.liveSetDef(v)));
      pop.append(d);
      pop.append(el('p','whonote','You are the admin. Changes apply right away for everyone in the session.'));
    }else pop.append(el('p','whonote','The host controls what each person can do.'));
  }
  function place(){
    const r=box.getBoundingClientRect();
    if(innerWidth<=700){pop.style.left='10px';pop.style.right='10px';pop.style.top=Math.max(56,r.bottom+8)+'px'}
    else{pop.style.left='';pop.style.top=(r.bottom+8)+'px';pop.style.right=Math.max(8,innerWidth-r.right)+'px'}
  }
  box.style.cursor='pointer';box.title='Who is here';
  box.addEventListener('click',e=>{e.stopPropagation();pop.hidden=!pop.hidden;if(!pop.hidden){build();place()}});
  document.addEventListener('click',e=>{if(!pop.hidden&&!pop.contains(e.target)&&!box.contains(e.target))pop.hidden=true});
  addEventListener('resize',()=>{if(!pop.hidden)place()});
  // keep it fresh while open
  const old=AQ.hooks.permsChanged;
  AQ.hooks.permsChanged=()=>{if(old)old();if(!pop.hidden)build()};
  setInterval(()=>{if(!pop.hidden&&document.activeElement!==pop.querySelector('select'))build()},2500);
}
