// Saves the chat and voice messages of a live room on the server, so people can come back later.
// It reuses the existing share storage (no database changes): one row for the message list,
// one small row per voice message. Anyone with the room link can read them, same as the canvas.
import {clip,num,safeColor,b64,unb64} from './util.js';
const MAX_MSGS=200,AUDIO_LIMIT=95000;
const MIME_RE=/^audio\/(webm|ogg|mp4|mpeg|wav)/;
const B64_RE=/^[A-Za-z0-9+/]+={0,2}$/;
const ID_RE=/^[A-Za-z0-9]{6,20}$/;

export function cleanMsg(m){
  if(!m||typeof m!=='object'||!ID_RE.test(String(m.id||'')))return null;
  const r={id:m.id,at:num(m.at,0,9e15,0),u:clip(m.u,24),n:clip(m.n,24)||'Guest',c:safeColor(m.c,'#16803c')};
  if(typeof m.e==='string'&&m.e.trim())r.e=clip(m.e,120);
  else if(typeof m.t==='string'&&m.t.trim())r.t=clip(m.t,m.u==='ai'?1600:500);
  else if(m.v){r.v=1;r.d=num(m.d,0,120000,0);const t=(String(m.m||'').match(MIME_RE)||[])[0];if(!t)return null;r.m=t}
  else return null;
  return r;
}
export function createHistory(AQ,room){
  const rpc=(fn,args)=>AQ.rt().rpc(fn,args);
  const logId='L'+room.slice(0,20),key=(room+room).slice(0,24);
  let msgs=[],timer=0;
  const merge=(a,b)=>{
    const by=new Map();
    [...a,...b].forEach(m=>{const o=by.get(m.id);if(!o||(m.v&&!o.v))by.set(m.id,m)});
    return [...by.values()].sort((x,y)=>x.at-y.at).slice(-MAX_MSGS);
  };
  async function fetchLog(){
    const r=await rpc('aveniq_cv_get_share',{p_id:logId});
    if(r.error||!r.data||!r.data.length)return [];
    const p=r.data[0].plan;
    return (Array.isArray(p&&p.msgs)?p.msgs:[]).map(cleanMsg).filter(Boolean);
  }
  async function flush(){
    try{
      msgs=merge(msgs,await fetchLog());
      await rpc('aveniq_cv_save_share',{p_id:logId,p_key:key,p_title:'chat',p_plan:{v:1,msgs}});
    }catch{}
  }
  return {
    async load(){try{const l=await fetchLog();msgs=merge(msgs,l);return msgs}catch{return msgs}},
    note(m){msgs=merge(msgs,[m])},            // remember a message from someone else (not saved by us)
    add(m){msgs=merge(msgs,[m]);clearTimeout(timer);timer=setTimeout(flush,1200)}, // our own message: save it
    async saveAudio(id,b64s,mime,ms){
      if(b64s.length>AUDIO_LIMIT)return false;
      try{const r=await rpc('aveniq_cv_save_share',{p_id:'V'+id,p_key:key,p_title:'voice',p_plan:{a:b64s,m:mime,d:ms}});return !r.error}catch{return false}
    },
    async fetchAudio(id){
      const r=await rpc('aveniq_cv_get_share',{p_id:'V'+id});
      const p=r.data&&r.data[0]&&r.data[0].plan;
      const type=(String(p&&p.m||'').match(MIME_RE)||[])[0];
      if(!p||!type||typeof p.a!=='string'||p.a.length>AUDIO_LIMIT+10||!B64_RE.test(p.a))throw new Error('no audio');
      const bin=atob(p.a),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      return new Blob([u],{type});
    },
    flushNow:flush,
    // The canvas itself (notes, sketch, plan) is saved too, in up to 6 small rows, so late joiners see everything.
    async saveState(u8){
      const s=b64(u8),n=Math.ceil(s.length/90000)||1;
      if(n>6)return false;
      try{
        const rs=await Promise.all(Array.from({length:n},(_,k)=>rpc('aveniq_cv_save_share',{p_id:'S'+room.slice(0,16)+k,p_key:key,p_title:'state',p_plan:{n,d:s.slice(k*90000,(k+1)*90000)}})));
        return rs.every(r=>!r.error);
      }catch{return false}
    },
    async loadState(){
      try{
        const get=async k=>{const r=await rpc('aveniq_cv_get_share',{p_id:'S'+room.slice(0,16)+k});return r.data&&r.data[0]&&r.data[0].plan};
        const first=await get(0);if(!first||typeof first.d!=='string')return null;
        const n=num(first.n,1,6,1),rest=await Promise.all(Array.from({length:n-1},(_,i)=>get(i+1)));
        let s=first.d;for(const p of rest){if(!p||typeof p.d!=='string')return null;s+=p.d}
        if(s.length>600000||!B64_RE.test(s))return null;
        return unb64(s);
      }catch{return null}
    }
  };
}
