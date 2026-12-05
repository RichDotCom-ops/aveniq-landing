// Marrow AI in the chat: write "@marrow tell @Sam to review the plan by Friday".
// The AI answers in the chat, messages the people you mention, and adds the work to the plan.
// Matches @marrow anywhere in a message (and common misspellings), so "hey @marrow what's left?" works too.
export const ASK_RE=/(^|\s)(?:@(?:m[oa]rr?[oa]?w|moro|ai)|(?:hey|hi|ok|okay|yo|hello)[\s,]+m[oa]rr?[oa]?w)\b[\s,:\-]*|^m[oa]rr?[oa]?w\b[\s,:\-]+(?=\S)/i;
export function createAssistant(AQ,{solo,typing,post,people,myName,canEdit,recent,remind,notify}){
  let busy=false;
  const planText=()=>{
    const P=AQ.state().cur&&AQ.state().cur.plan;if(!P)return '';
    const f=(t,l)=>(l&&l.length?t+': '+l.map(x=>x.t+(x.o&&x.o.length?' ('+x.o.map(o=>'@'+o).join(', ')+')':'')+(x.done?' [done]':'')).join('; '):'');
    return [f('Decisions',P.d),f('Actions',P.a),f('Blockers',P.b)].filter(Boolean).join('\n');
  };
  const sketchText=()=>{
    const o=(AQ.state().cur&&AQ.state().cur.objs)||[];if(!o.length)return '';
    const cnt={},lab=[];
    o.forEach(x=>{if(!x||!x.t)return;cnt[x.t]=(cnt[x.t]||0)+1;const l=String(x.l||x.s&&typeof x.s==='string'&&x.s||'').trim();if(l&&lab.length<40)lab.push(x.t+': '+l.slice(0,70))});
    return Object.keys(cnt).map(k=>cnt[k]+' '+k).join(', ')+(lab.length?'\nLabels:\n'+lab.join('\n'):'');
  };
  const nowLocal=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())+' ('+d.toLocaleDateString([], {weekday:'long'})+')'};
  async function token(){
    try{const sb=AQ.sb(),st=AQ.state();if(sb&&st.me){const r=await sb.auth.getSession();if(r.data&&r.data.session)return r.data.session.access_token}}catch{}
    return AQ.cfg.key;
  }
  function addActions(list,decs,blks){
    decs=decs||[];blks=blks||[];
    if(!(list.length+decs.length+blks.length)||!canEdit())return 0;
    const st=AQ.state(),cur=st.cur;
    const P=Object.assign({d:[],a:[],b:[],f:[],sum:'',skip:0,ai:0},cur.plan||{});
    P.a=(P.a||[]).slice();
    let n=0;
    list.forEach(a=>{
      const t=a.task.trim();if(!t||P.a.some(x=>String(x.t).toLowerCase()===t.toLowerCase()))return;
      P.a.push({t,o:a.owner?[a.owner]:[],s:[],done:false,who:'',due:a.due||'',priority:'',m:true});n++;
    });
    const addT=(k,arr)=>{P[k]=(P[k]||[]).slice();arr.forEach(t=>{t=String(t).trim();if(!t||P[k].some(x=>String(x.t).toLowerCase()===t.toLowerCase()))return;P[k].push({t,o:[],s:[],done:false,who:'',due:'',priority:'',m:true});n++})};
    addT('d',decs);addT('b',blks);
    if(n){AQ.setPlan(P);AQ.persist()}
    return n;
  }
  const HELP='I am Marrow AI. I can see your notes, plan, sketch and call captions. Try: "@marrow what is left to do?", "@marrow tell @Sam to review the plan by Friday", "@marrow remind us tomorrow at 9", "@marrow mark the budget task done", or "@marrow summarize the call".';
  function markDone(list){
    if(!list||!list.length||!canEdit())return [];
    const cur=AQ.state().cur,P=cur&&cur.plan;if(!P)return [];
    const hit=[],norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim();
    const A=(P.a||[]).map(x=>Object.assign({},x));
    list.forEach(t=>{const n=norm(t);if(!n)return;const i=A.findIndex(x=>!x.done&&(norm(x.t)===n||norm(x.t).includes(n)||n.includes(norm(x.t))));if(i>=0){A[i].done=true;hit.push(A[i].t)}});
    if(hit.length){AQ.setPlan(Object.assign({},P,{a:A}));AQ.persist()}
    return hit;
  }
  async function ask(text){
    const q=text.replace(ASK_RE,'$1').trim();
    if(!q){post('Hi! What do you need? Try "what is left?", "write an agenda in the notes" or "remind me tomorrow at 9".');return}
    if(/^(help|\?|what can you do\??|commands)$/i.test(q)){post(HELP);return}
    if(busy){AQ.toast('Marrow AI is still working on your last request.');return}
    busy=true;if(typing)typing(true);else AQ.toast('Marrow AI is on it…');
    try{
      const notes=(AQ.$('#notes')||{}).value||'';
      window.mtrack&&window.mtrack('ai_ask');
      const payload=JSON.stringify({mode:'assist',now:nowLocal(),question:q,from:myName(),people:people(),notes:notes.slice(0,5000),plan:planText(),sketch:sketchText(),transcript:(AQ.hooks.callTranscript&&AQ.hooks.callTranscript())||'',chat:recent?recent():''});
      const url=AQ.cfg.stt.replace('aveniq-stt','aveniq-ai'),tok=await token();
      const go=async()=>{
        const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),32000);
        try{const r=await fetch(url,{method:'POST',signal:ac.signal,headers:{'Content-Type':'application/json',apikey:AQ.cfg.key,Authorization:'Bearer '+tok},body:payload});
          const j=await r.json().catch(()=>({}));j._s=r.status;return j}
        finally{clearTimeout(tm)}
      };
      let j;
      try{j=await go()}catch{j={_s:0}}
      if((!j.ok||!j.assist)&&j.error!=='limit'&&(j._s===0||j._s>=500||j._s===429)){await new Promise(z=>setTimeout(z,1500));try{j=await go()}catch{j={_s:0}}}
      if(!j.ok||!j.assist){post('Sorry, I could not do that right now.'+(j&&j.error==='limit'&&j.msg?' '+j.msg:j._s===0?' I could not reach the AI, check your connection and ask again.':' Try again in a moment.'));return}
      const A=j.assist;
      if(A.reply)post(A.reply);
      const here=people().map(x=>String(x).trim().split(/\s+/)[0].toLowerCase());
      if(solo&&solo()&&A.messages.length){post('I can only message teammates inside a live session. Start one and ask again.');A.messages=[]}
      A.messages.forEach(m=>{
        const t=/^@/.test(m.text)?m.text:'@'+m.to+' '+m.text;post(t);
        if(notify&&!here.includes(m.to.toLowerCase()))notify(m.to,t); // not in the session now: leave it in their inbox
      });
      let rn=0;
      (A.reminders||[]).forEach(x=>{if(remind&&remind(x.to,x.text,x.at))rn++});
      const n=addActions(A.actions,A.decisions,A.blockers);
      const dn=markDone(A.done);
      let wrote=false;
      if(A.notes_add&&canEdit()){
        const ta=AQ.$('#notes');
        if(ta){const cur=ta.value||'';ta.value=cur+(cur&&!/\n$/.test(cur)?'\n\n':'')+A.notes_add;ta.dispatchEvent(new Event('input',{bubbles:true}));wrote=true;AQ.toast('Marrow added to the notes.')}
      }else if(A.notes_add)post('You have view-only access, so I could not write in the notes.');
      if(A.organize&&canEdit()){setTimeout(()=>{const b=AQ.$('#org')||AQ.$('#org2');if(b&&!b.disabled)b.click()},wrote?400:0)}
      if(n||dn.length){
        const bits=[];
        if(n)bits.push(n+' new item'+(n===1?'':'s'));
        if(dn.length)bits.push(dn.length+' marked done');
        AQ.toast('Plan updated: '+bits.join(', ')+'.');
        if(!A.reply)post('Plan updated: '+bits.join(', ')+'.'+(dn.length?' Done: '+dn.join('; '):''));
      }else if((A.actions.length||A.done.length)&&!canEdit())post('You have view-only access, so I could not change the plan. Ask the host for edit access.');
      if(rn&&!A.reply)post('Okay, I set '+rn+' reminder'+(rn===1?'':'s')+'.');
      if(!A.reply&&!A.messages.length&&!A.actions.length&&!(A.done||[]).length&&!A.notes_add&&!A.organize&&!rn)post('I did not find anything to do there. Try: @marrow tell @Sam to review the plan.');
    }catch{post('Sorry, I could not reach the AI. Try again in a moment.')}
    finally{busy=false;if(typing)typing(false)}
  }
  const addItems=(it)=>addActions(it.a||[],it.d||[],it.b||[]);
  return {ask,addItems,isAsk:t=>ASK_RE.test(t)};
}
