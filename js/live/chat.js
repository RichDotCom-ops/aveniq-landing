// Live chat panel: text and voice messages. Old messages are loaded from the server when you join.
import {canRecord,startRecorder,errMsg,fmt} from '../voice/recorder.js';
import {transcribe} from '../voice/stt.js';
import {safeColor} from './util.js';
export function createChat(AQ,api){
  const btn=AQ.$('#chat-btn'),badge=AQ.$('#chat-n');
  if(!btn)return {setActive(){},setSolo(){},typing(){},reset(){},suggest(){},addText(){},addVoice(){},setHistory(){},addEvent(){}};
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const box=el('div','');box.id='chat';box.hidden=true;
  const head=el('div','chat-h'),close=el('button','ib');close.innerHTML='<svg class="i"><use href="#i-close"/></svg>';close.setAttribute('aria-label','Close chat');
  const tabC=el('button','tab on','Chat'),tabA=el('button','tab','Activity');head.append(tabC,tabA,close);
  const list=el('div','chat-l');list.setAttribute('aria-live','polite');
  const act=el('div','chat-l act');act.hidden=true;
  const row=el('div','chat-r'),inp=el('input','in');inp.placeholder='Message, or ask Marrow anything…';inp.maxLength=500;
  const mic=el('button','tb');mic.title='Record a voice message';mic.innerHTML='<svg class="i"><use href="#i-mic"/></svg>';
  const send=el('button','tb');send.title='Send';send.innerHTML='<svg class="i"><use href="#i-send"/></svg>';
  const ai=el('button','tb ai');ai.title='Ask Marrow AI (click, then say or type what you need)';ai.setAttribute('aria-label','Ask Marrow AI');ai.innerHTML='<svg class="i"><use href="#i-spark"/></svg>';
  const sug=el('div','chat-s');sug.hidden=true;
  row.append(inp,ai,mic,send);box.append(head,list,act,sug,row);
  const tab=a=>{list.hidden=a;act.hidden=!a;row.hidden=a;tabC.classList.toggle('on',!a);tabA.classList.toggle('on',a)};
  tabC.onclick=()=>tab(false);tabA.onclick=()=>tab(true);document.body.appendChild(box);
  let solo=false,unread=0,rec=null,urls=[],seen=new Set(),items=[];
  const show=on=>{box.hidden=!on;if(on){unread=0;badge.hidden=true;inp.focus();list.scrollTop=list.scrollHeight}};
  // In a fullscreen call only the call itself is drawn, so the chat has to live inside it then.
  document.addEventListener('fullscreenchange',()=>{const f=document.fullscreenElement;(f&&f.id==='call'?f:document.body).appendChild(box)});
  btn.addEventListener('click',()=>show(box.hidden));close.onclick=()=>show(false);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden&&(box.contains(document.activeElement)||innerWidth<=700))show(false)});

  function shell(who,mine,body,at){
    const m=el('div','msg'+(mine?' mine':'')),n=el('span','who',mine?'You':who.name);
    n.style.color=safeColor(who.color,'#16803c');
    if(at){const t=el('time','',new Date(at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}));n.append(' ',t)}
    m.append(n,body);return m;
  }
  function textBody(text){
    const d=el('div','body'),me=String(api.myName&&api.myName()||'').trim().split(/\s+/)[0].toLowerCase();
    String(text).split(/(@[\p{L}\p{N}_-]+)/u).forEach(part=>{
      if(/^@[\p{L}\p{N}_-]+$/u.test(part)){const sp=el('span','cmen'+(me&&part.slice(1).toLowerCase()===me?' me':''),part);d.append(sp)}
      else if(part)d.append(document.createTextNode(part));
    });
    return d;
  }
  function player(blob,ms){
    const url=URL.createObjectURL(blob);urls.push(url);
    const b=el('div','body'),a=el('audio');a.controls=true;a.preload='metadata';a.src=url;
    const tx=el('button','tb','Transcribe'),out=el('p','tx');
    tx.onclick=async()=>{tx.disabled=true;tx.textContent='…';try{out.textContent=await transcribe(AQ,blob)||'(no speech)';tx.remove()}catch{tx.disabled=false;tx.textContent='Transcribe';AQ.toast('Could not transcribe.')}};
    b.append(a,el('small','',ms?fmt(ms/1000):''),tx,out);return b;
  }
  function savedVoiceBody(m){            // voice message loaded from the server: fetch the audio when asked
    const b=el('div','body'),go=el('button','tb','Play voice message'+(m.d?' · '+fmt(m.d/1000):''));
    go.onclick=async()=>{
      go.disabled=true;go.textContent='Loading…';
      try{const blob=await api.fetchAudio(m.id);const p=player(blob,m.d);b.replaceWith(p);const a=p.querySelector('audio');a.play().catch(()=>{})}
      catch{go.disabled=false;go.textContent='Could not load. Tap to retry'}
    };
    b.append(go);return b;
  }
  function push(node,mine,preview,who,silent){
    list.appendChild(node);
    while(list.children.length>200)list.firstChild.remove();
    list.scrollTop=list.scrollHeight;
    if(!mine&&!silent&&AQ.sound)AQ.sound('msg');if(!mine&&!silent&&box.hidden){unread++;badge.textContent=unread;badge.hidden=false;AQ.toast(who.name+': '+preview)}
  }
  function once(id){if(!id)return true;if(seen.has(id))return false;seen.add(id);return true}
  function addText(who,text,mine,o={}){if(!once(o.id))return;items.push({id:o.id,at:o.at||Date.now()});push(shell(who,mine,textBody(text),o.at),mine,text.slice(0,40),who,o.silent)}
  function addVoice(who,blob,ms,mine,o={}){if(!once(o.id))return;items.push({id:o.id,at:o.at||Date.now()});push(shell(who,mine,player(blob,ms),o.at),mine,'voice message',who,o.silent)}
  // Rebuild the list with the saved messages first, then anything that arrived live.
  function setHistory(msgs){
    const live=Array.from(list.children);
    list.textContent='';
    msgs.forEach(m=>{
      if(seen.has(m.id))return;seen.add(m.id);
      const mine=m.u&&m.u===api.uid(),who={name:m.n,color:m.c};
      if(m.e){act.appendChild(eventNode(Object.assign({mine},who),m.e,m.at));return}
      list.appendChild(shell(who,mine,m.v?savedVoiceBody(m):textBody(m.t),m.at));
    });
    live.forEach(n=>list.appendChild(n));
    list.scrollTop=list.scrollHeight;
  }
  function eventNode(who,text,at){
    const e=el('div','ev'),dot=el('i');dot.style.background=safeColor(who.color,'#16803c');
    e.append(dot,el('span','',(who.mine?'You':who.name)+' '+text),el('time','',new Date(at||Date.now()).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})));return e;
  }
  function addEvent(who,text,at,id,mine){if(!once(id))return;act.appendChild(eventNode(Object.assign({mine},who),text,at));act.scrollTop=act.scrollHeight}
  // Marrow's own suggestions: one-tap cards for things it noticed in the chat
  let auto=false;try{auto=localStorage.getItem('aq_auto')==='1'}catch{}
  const shown=new Set();
  function suggest(s,accept){
    const key=s.kind+'|'+s.text.toLowerCase();if(shown.has(key))return;shown.add(key);
    if(auto&&s.kind!=='remind'){accept(s);return}
    const c=el('div','sg'),ic=el('span','sgi');ic.innerHTML='<svg class="i"><use href="#i-spark"/></svg>';
    const tx=el('span','sgt'),k=el('b','',s.label+': ');tx.append(k,document.createTextNode(s.kind==='remind'?'':s.text+(s.due?' (by '+s.due+')':'')));
    const add=el('button','tb',s.kind==='remind'?'Remind':'Add to plan'),no=el('button','tb x','Dismiss');
    no.setAttribute('aria-label','Dismiss');no.innerHTML='<svg class="i"><use href="#i-close"/></svg>';
    const gone=()=>{c.remove();sug.hidden=!sug.children.length};
    add.onclick=()=>{accept(s);gone()};no.onclick=gone;
    const al=el('label','sga'),cb=el('input');cb.type='checkbox';al.append(cb,document.createTextNode(' Always'));al.title='Add things like this automatically from now on';
    cb.onchange=()=>{auto=cb.checked;try{localStorage.setItem('aq_auto',auto?'1':'0')}catch{}if(auto){accept(s);gone();AQ.toast('Marrow will add tasks, decisions and blockers from chat automatically. Turn off in the chat Activity tab.')}};
    c.append(ic,tx,add,no);if(s.kind!=='remind')c.append(al);
    sug.appendChild(c);while(sug.children.length>2)sug.firstChild.remove();sug.hidden=false;
    setTimeout(()=>{if(c.isConnected)gone()},45000);
  }
  let tnode=null;
  function typing(on){
    if(tnode){tnode.remove();tnode=null}
    if(!on)return;
    tnode=el('div','msg typing');tnode.append(el('span','who','Marrow AI'),el('div','body','Thinking…'));
    list.appendChild(tnode);list.scrollTop=list.scrollHeight;
  }
  function sendText(){const t=inp.value.trim().slice(0,500);if(!t)return;inp.value='';api.sendText(t)}
  // "Ask Marrow": say it out loud (where the browser can listen) or type after the @marrow prefix
  let sr=null;
  ai.onclick=()=>{
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(sr){try{sr.stop()}catch{}return}
    if(!SR){inp.value=/^\s*@(m[oa]rrow|ai)\b/i.test(inp.value)?inp.value:'@marrow '+inp.value;inp.focus();return}
    sr=new SR();sr.lang=navigator.language||'en-US';sr.interimResults=true;sr.continuous=false;
    ai.classList.add('rec');inp.placeholder='Listening… say what you need';let heard='';
    sr.onresult=e=>{heard=Array.from(e.results).map(r=>r[0].transcript).join(' ').trim();inp.value=('@marrow '+heard).slice(0,500)};
    sr.onerror=e=>{if(e&&(e.error==='not-allowed'||e.error==='service-not-allowed'))AQ.toast('Microphone blocked for voice requests.')};
    sr.onend=()=>{sr=null;ai.classList.remove('rec');inp.placeholder='Message, or ask Marrow anything…';if(heard.length>2)sendText();else inp.value=''};
    try{sr.start()}catch{sr=null;ai.classList.remove('rec')}
  };
  send.onclick=sendText;inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();sendText()}});
  mic.onclick=async()=>{
    if(rec){const r=rec;rec=null;mic.classList.remove('rec');inp.placeholder='Message…';const out=await r.stop();if(out.blob.size>1500)api.sendVoice(out.blob,out.ms);else AQ.toast('Too short.');return}
    if(!canRecord()){AQ.toast('Voice messages are not supported on this browser.');return}
    try{rec=await startRecorder(30,s=>{inp.placeholder='Recording '+fmt(s)+' · tap mic to send'},()=>mic.click(),16000)}catch(e){AQ.toast(errMsg(e));return}
    mic.classList.add('rec');
  };
  return {
    addText,addVoice,setHistory,addEvent,suggest,typing,setAuto(v){auto=!!v;try{localStorage.setItem('aq_auto',v?'1':'0')}catch{}},open(){show(true)},
    setActive(on){solo=false;mic.hidden=false;btn.hidden=!on;if(!on)show(false);inp.placeholder='Message, or ask Marrow anything…'},
    setSolo(on){solo=!!on;btn.hidden=!on;mic.hidden=!!on;if(on)inp.placeholder='Ask Marrow anything…';else show(false)},
    reset(){list.textContent='';act.textContent='';urls.forEach(u=>URL.revokeObjectURL(u));urls=[];seen=new Set();items=[];unread=0;badge.hidden=true;if(rec){rec.cancel();rec=null;mic.classList.remove('rec')}}
  };
}
