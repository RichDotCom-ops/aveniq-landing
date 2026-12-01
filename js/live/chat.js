// Live chat: text and voice messages between people in the same live session.
import {canRecord,startRecorder,errMsg,fmt} from '../voice/recorder.js';
import {transcribe} from '../voice/stt.js';
import {safeColor} from './util.js';
export function createChat(AQ,api){
  const btn=AQ.$('#chat-btn'),badge=AQ.$('#chat-n');
  if(!btn)return {setActive(){},reset(){},addText(){},addVoice(){}};
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const box=el('div','');box.id='chat';box.hidden=true;
  const head=el('div','chat-h'),close=el('button','ib','×');close.setAttribute('aria-label','Close chat');
  head.append(el('strong','','Live chat'),close);
  const list=el('div','chat-l');list.setAttribute('aria-live','polite');
  const row=el('div','chat-r'),inp=el('input','in');inp.placeholder='Message…';inp.maxLength=500;
  const mic=el('button','tb');mic.title='Record a voice message';mic.innerHTML='<svg class="i"><use href="#i-mic"/></svg>';
  const send=el('button','tb');send.title='Send';send.innerHTML='<svg class="i"><use href="#i-send"/></svg>';
  row.append(inp,mic,send);box.append(head,list,row);document.body.appendChild(box);
  let unread=0,rec=null,urls=[];
  const show=on=>{box.hidden=!on;if(on){unread=0;badge.hidden=true;inp.focus();list.scrollTop=list.scrollHeight}};
  btn.addEventListener('click',()=>show(box.hidden));close.onclick=()=>show(false);
  function add(who,mine,body,preview){
    const m=el('div','msg'+(mine?' mine':'')),n=el('span','who',mine?'You':who.name);
    n.style.color=safeColor(who.color,'#16803c');m.append(n,body);list.appendChild(m);
    while(list.children.length>60){const o=list.firstChild;o.remove()}
    list.scrollTop=list.scrollHeight;
    if(!mine&&box.hidden){unread++;badge.textContent=unread;badge.hidden=false;AQ.toast(who.name+': '+preview)}
  }
  function addText(who,text,mine){add(who,mine,el('div','body',text),text.slice(0,40))}
  function addVoice(who,blob,ms,mine){
    const url=URL.createObjectURL(blob);urls.push(url);
    const b=el('div','body'),a=el('audio');a.controls=true;a.preload='metadata';a.src=url;
    const meta=el('small','',ms?fmt(ms/1000):''),tx=el('button','tb','Transcribe'),out=el('p','tx');
    tx.onclick=async()=>{tx.disabled=true;tx.textContent='…';try{out.textContent=await transcribe(AQ,blob)||'(no speech)';tx.remove()}catch{tx.disabled=false;tx.textContent='Transcribe';AQ.toast('Could not transcribe.')}};
    b.append(a,meta,tx,out);add(who,mine,b,'voice message');
  }
  function sendText(){const t=inp.value.trim().slice(0,500);if(!t)return;inp.value='';api.sendText(t)}
  send.onclick=sendText;inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();sendText()}});
  mic.onclick=async()=>{
    if(rec){const r=rec;rec=null;mic.classList.remove('rec');inp.placeholder='Message…';const out=await r.stop();if(out.blob.size>1500)api.sendVoice(out.blob,out.ms);else AQ.toast('Too short.');return}
    if(!canRecord()){AQ.toast('Voice messages are not supported on this browser.');return}
    try{rec=await startRecorder(60,s=>{inp.placeholder='Recording '+fmt(s)+' · tap mic to send'},()=>mic.click())}catch(e){AQ.toast(errMsg(e));return}
    mic.classList.add('rec');
  };
  return {
    addText,addVoice,
    setActive(on){btn.hidden=!on;if(!on)show(false)},
    reset(){list.textContent='';urls.forEach(u=>URL.revokeObjectURL(u));urls=[];unread=0;badge.hidden=true;if(rec){rec.cancel();rec=null;mic.classList.remove('rec')}}
  };
}
