// Morrow AI in the chat: write "@morrow tell @Sam to review the plan by Friday".
// The AI answers in the chat, messages the people you mention, and adds the work to the plan.
export const ASK_RE=/^\s*@(morrow|ai)\b[\s,:\-]*/i;
export function createAssistant(AQ,{post,people,myName,canEdit}){
  let busy=false;
  const planText=()=>{
    const P=AQ.state().cur&&AQ.state().cur.plan;if(!P)return '';
    const f=(t,l)=>(l&&l.length?t+': '+l.map(x=>x.t+(x.o&&x.o.length?' ('+x.o.map(o=>'@'+o).join(', ')+')':'')+(x.done?' [done]':'')).join('; '):'');
    return [f('Decisions',P.d),f('Actions',P.a),f('Blockers',P.b)].filter(Boolean).join('\n');
  };
  async function token(){
    try{const sb=AQ.sb(),st=AQ.state();if(sb&&st.me){const r=await sb.auth.getSession();if(r.data&&r.data.session)return r.data.session.access_token}}catch{}
    return AQ.cfg.key;
  }
  function addActions(list){
    if(!list.length||!canEdit())return 0;
    const st=AQ.state(),cur=st.cur;
    const P=Object.assign({d:[],a:[],b:[],f:[],sum:'',skip:0,ai:0},cur.plan||{});
    P.a=(P.a||[]).slice();
    let n=0;
    list.forEach(a=>{
      const t=a.task.trim();if(!t||P.a.some(x=>String(x.t).toLowerCase()===t.toLowerCase()))return;
      P.a.push({t,o:a.owner?[a.owner]:[],s:[],done:false,who:'',due:a.due||'',priority:''});n++;
    });
    if(n){AQ.setPlan(P);AQ.persist()}
    return n;
  }
  async function ask(text){
    const q=text.replace(ASK_RE,'').trim();
    if(!q){AQ.toast('Ask Morrow something, like: @morrow tell @Sam to review the plan by Friday');return}
    if(busy){AQ.toast('Morrow AI is still working on your last request.');return}
    busy=true;AQ.toast('Morrow AI is on it…');
    try{
      const notes=(AQ.$('#notes')||{}).value||'';
      const r=await fetch(AQ.cfg.stt.replace('aveniq-stt','aveniq-ai'),{method:'POST',headers:{'Content-Type':'application/json',apikey:AQ.cfg.key,Authorization:'Bearer '+await token()},
        body:JSON.stringify({mode:'assist',question:q,from:myName(),people:people(),notes:notes.slice(0,3000),plan:planText()})});
      const j=await r.json().catch(()=>({}));
      if(!j.ok||!j.assist){post('Sorry, I could not do that right now.'+(j&&j.error==='limit'&&j.msg?' '+j.msg:' Try again in a moment.'));return}
      const A=j.assist;
      if(A.reply)post(A.reply);
      A.messages.forEach(m=>post(/^@/.test(m.text)?m.text:'@'+m.to+' '+m.text));
      const n=addActions(A.actions);
      if(n)AQ.toast('Added '+n+' action item'+(n===1?'':'s')+' to the plan.');
      if(!A.reply&&!A.messages.length)post('I did not find anything to do there. Try: @morrow tell @Sam to review the plan.');
    }catch{post('Sorry, I could not reach the AI. Try again in a moment.')}
    finally{busy=false}
  }
  return {ask,isAsk:t=>ASK_RE.test(t)};
}
