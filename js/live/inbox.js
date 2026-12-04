// Your inbox: mentions left while you were away and reminders that have come due. Checked when the app opens and every minute.
export function createInbox(AQ){
  let box=null,busy=false;
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  function host(){if(!box){box=el('div','inbox');box.setAttribute('aria-live','polite');document.body.appendChild(box)}return box}
  function card(r){
    const c=el('div','inb '+r.kind);
    const h=el('b','',r.kind==='reminder'?'Reminder':(r.by_name?r.by_name+' mentioned you':'You were mentioned'));
    const p=el('p','',r.text);const x=el('button','ib');x.innerHTML='<svg class="i"><use href="#i-close"/></svg>';x.setAttribute('aria-label','Dismiss');
    x.onclick=()=>c.remove();c.append(h,p,x);host().prepend(c);
    while(box.children.length>4)box.lastChild.remove();
    if(AQ.sound)AQ.sound('mention');
    try{if('Notification' in window&&Notification.permission==='granted'&&document.hidden)new Notification(r.kind==='reminder'?'Marrow reminder':'Marrow',{body:r.text})}catch{}
  }
  async function check(){
    const st=AQ.state(),sb=AQ.sb&&AQ.sb();
    if(busy||!sb||!st.me)return;busy=true;
    try{
      const {data,error}=await sb.from('morrow_inbox').select('id,kind,text,by_name,due_at').eq('seen',false).lte('due_at',new Date().toISOString()).order('due_at',{ascending:true}).limit(5);
      if(error||!data||!data.length)return;
      data.forEach(card);
      await sb.from('morrow_inbox').update({seen:true}).in('id',data.map(r=>r.id));
    }catch{}finally{busy=false}
  }
  setTimeout(check,2500);setInterval(check,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
  // ask once, after a click, so reminders can also pop up while the tab is in the background
  document.addEventListener('click',function ask(){
    document.removeEventListener('click',ask);
    try{if('Notification' in window&&Notification.permission==='default'&&AQ.state().me)Notification.requestPermission()}catch{}
  },{once:true});
  return {check};
}
