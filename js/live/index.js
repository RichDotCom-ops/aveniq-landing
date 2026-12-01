// Live editing: two or more people edit the same canvas and see each other's changes right away.
// Notes, sketch, title and plan are shared through a CRDT (Yjs) so edits merge instead of overwriting.
import {ROOM_RE,b64,unb64,clip,safeColor} from './util.js';
import {openChannel} from './channel.js';
import {bindText} from './text.js';
import {bindObjs} from './objs.js';
import {createCursors} from './cursors.js';
import {createUI} from './ui.js';
import {cleanPeer} from './validate.js';
import {createChat} from './chat.js';
import {toBase64} from '../voice/stt.js';

const AQ=window.AQ,Y=window.Y;
const MAX_B64=500000,CHUNK=100000;
let S=null; // the active live session, if any
let ui={render(){}};
let chat={setActive(){},reset(){},addText(){},addVoice(){}};
const B64_RE=/^[A-Za-z0-9+/]+={0,2}$/;

const link=room=>location.origin+location.pathname+'?live='+room;
const count=()=>S?Math.max(1,S.peerCount):0;
function status(t){AQ.setStatus(t)}

function connect(room,isHost){
  const st=AQ.state();
  const key=AQ.rid(10),color=AQ.colorFor(key);
  const name=clip((st.me&&st.me.name)||('Guest '+key.slice(0,3)),24);
  const doc=new Y.Doc(),ytext=doc.getText('notes'),yobjs=doc.getMap('objs'),ymeta=doc.getMap('meta');
  const ta=AQ.$('#notes'),ti=AQ.$('#title');
  const sess=S={room,isHost,key,name,color,doc,ymeta,synced:false,applying:false,planJson:'',peerCount:1,pending:[],flushT:0,chunks:{},reqT:0,reqN:0,
    t:bindText(ta,ytext,doc,'local'),o:bindObjs(AQ,doc,yobjs,'local')};
  const send=(k,d)=>sess.ch&&sess.ch.send(k,d);
  sess.send=send;
  sess.cursors=createCursors(AQ,send);
  sess.detach=sess.cursors.attach(AQ.$('#cv'));
  AQ.hooks.drawRemote=cx=>{if(S)S.cursors.drawRemote(cx)};

  // send big payloads in pieces (realtime messages have a size limit)
  function sendBig(kind,u8){
    const s=b64(u8);
    if(s.length<=CHUNK){send(kind,{u:s});return}
    const id=AQ.rid(8),n=Math.ceil(s.length/CHUNK);
    for(let i=0;i<n;i++)send('chunk',{id,i,n,kind,d:s.slice(i*CHUNK,(i+1)*CHUNK)});
  }
  doc.on('update',(u,origin)=>{
    if(origin!=='local')return;
    sess.pending.push(u);
    if(!sess.flushT)sess.flushT=setTimeout(()=>{
      sess.flushT=0;const m=sess.pending.length>1?Y.mergeUpdates(sess.pending):sess.pending[0];sess.pending=[];sendBig('upd',m);
    },25);
  });
  doc.on('afterTransaction',tr=>{if(tr.origin==='remote')refreshUI()});

  function applyRemote(s){
    if(typeof s!=='string'||s.length>MAX_B64)return false;
    try{Y.applyUpdate(doc,unb64(s),'remote');return true}catch{return false}
  }
  function becomeSynced(){
    if(sess.synced)return;
    sess.synced=true;clearInterval(sess.reqT);
    ta.readOnly=false;ti.readOnly=false;
    refreshUI();status('Live');ui.render();
  }
  function refreshUI(){
    if(S!==sess)return;
    sess.applying=true;
    try{
      const title=clip(sess.ymeta.get('title'),60);
      if(title!==undefined&&ti.value!==title)ti.value=title;
      const ids=sess.o.pull();ids.forEach(id=>sess.cursors.dropStroke(id));
      const pj=sess.ymeta.get('plan');
      if(typeof pj==='string'&&pj!==sess.planJson){
        try{AQ.setPlan(pj?JSON.parse(pj):null)}catch{}
        const P=AQ.state().cur.plan;sess.planJson=P?JSON.stringify(P):'';
      }
      AQ.draw();AQ.persist();
    }finally{sess.applying=false}
  }
  function syncMeta(){
    const title=ti.value,P=AQ.state().cur.plan,pj=P?JSON.stringify(P):'';
    doc.transact(()=>{
      if(sess.ymeta.get('title')!==title)sess.ymeta.set('title',title);
      if(pj!==sess.planJson){sess.planJson=pj;sess.ymeta.set('plan',pj)}
    },'local');
  }
  function pushLocal(){sess.t.fromTextarea();syncMeta();sess.o.push()}
  sess.pushLocal=pushLocal;

  function seed(){pushLocal();becomeSynced()}
  function requestState(){send('req',{sv:b64(Y.encodeStateVector(doc))})}

  function onMessage(p){
    const who={id:clip(p.f,40),name:clip(p.n,24)||'Guest',color:safeColor(p.c,'#16803c')};
    switch(p.k){
      case 'upd':if(applyRemote(p.u)&&!sess.synced&&!sess.isHost)becomeSynced();break;
      case 'chunk':{
        if(typeof p.id!=='string'||p.id.length>16||!(p.n>0&&p.n<=40)||!(p.i>=0&&p.i<p.n)||typeof p.d!=='string'||p.d.length>CHUNK+10)return;
        const c=sess.chunks[p.id]||(sess.chunks[p.id]={n:p.n,parts:{},kind:p.kind,m:p.m,dur:p.dur});
        c.parts[p.i]=p.d;
        if(Object.keys(c.parts).length===c.n){
          let s='';for(let i=0;i<c.n;i++)s+=c.parts[i]||'';
          delete sess.chunks[p.id];
          if(c.kind==='voice')onVoice(who,c.m,s,c.dur);
          else if(applyRemote(s)&&(c.kind==='res'||!sess.synced))becomeSynced();
        }
        break;
      }
      case 'req':
        if(sess.synced&&typeof p.sv==='string'&&p.sv.length<20000){
          try{sendBig('res',Y.encodeStateAsUpdate(doc,unb64(p.sv)))}catch{}
        }
        break;
      case 'res':if(applyRemote(p.u))becomeSynced();break;
      case 'chat':if(typeof p.t==='string'&&p.t.trim())chat.addText(who,clip(p.t,500),false);break;
      case 'voice':onVoice(who,p.m,p.u,p.d);break;
      case 'cur':sess.cursors.onCursor(p,who);break;
      case 'stk':sess.cursors.onStroke(p,who);break;
      case 'bye':
        if(p.host===true&&!sess.isHost){AQ.toast('The host ended the live session. You keep a copy of this canvas.');leave(false)}
        break;
    }
  }
  function onVoice(who,mime,b64s,ms){
    const type=(String(mime||'').match(/^audio\/(webm|ogg|mp4|mpeg|wav)/)||[])[0];
    if(!type||typeof b64s!=='string'||b64s.length>420000||!B64_RE.test(b64s))return;
    try{chat.addVoice(who,new Blob([unb64(b64s)],{type}),Math.min(Number(ms)||0,120000),false)}catch{}
  }
  function onPresence(state){
    const list=[];
    Object.keys(state||{}).forEach(k=>(state[k]||[]).forEach(p=>{
      const c=cleanPeer(p);if(c&&c.id&&!list.some(x=>x.id===c.id))list.push({id:c.id,name:c.name,color:safeColor(p&&p.color,AQ.colorFor(c.id))});
    }));
    sess.peerCount=list.length;
    AQ.setPresence(list,sess.key);
    ui.render();
  }
  sess.ch=openChannel(AQ.rt(),room,{key,name,color},{
    onMessage,onPresence,
    onStatus(s){
      if(s==='SUBSCRIBED'){
        if(!sess.synced){
          if(isHost&&!AQ.state().cur.liveSeeded){AQ.state().cur.liveSeeded=true;seed()}
          else{
            requestState();
            if(isHost)setTimeout(()=>{if(S===sess&&!sess.synced)seed()},1500); // alone: our saved copy is the truth
            else{
              status('Waiting for the host…');
              sess.reqT=setInterval(()=>{if(S!==sess){return}if(sess.synced){clearInterval(sess.reqT);return}
                sess.reqN++;requestState();if(sess.reqN===8)AQ.toast('Still waiting. The host may be offline.')},2500);
            }
          }
        }else requestState();
      }else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'){status('Live connection lost · retrying')}
    }
  });
  if(!isHost){ta.readOnly=true;ti.readOnly=true}
  chat.setActive(true);
  ui.render();
  return sess;
}

function leave(announce){
  const s=S;if(!s)return;
  if(announce&&s.isHost)s.send('bye',{host:true});
  S=null;
  clearInterval(s.reqT);clearTimeout(s.flushT);
  try{s.detach()}catch{}
  try{s.ch.close()}catch{}
  try{s.t.destroy()}catch{}
  try{s.doc.destroy()}catch{}
  AQ.hooks.drawRemote=null;chat.setActive(false);chat.reset();
  AQ.$('#notes').readOnly=false;AQ.$('#title').readOnly=false;
  const cur=AQ.state().cur;
  if(cur){delete cur.liveRoom;delete cur.liveHost;delete cur.liveSeeded}
  AQ.setPresence([],null);
  AQ.setStatus('');AQ.save();AQ.draw();ui.render();
}

function selfWho(){return {name:S.name,color:S.color}}
function sendText(t){if(!S)return;S.send('chat',{t});chat.addText(selfWho(),t,true)}
async function sendVoice(blob,ms){
  if(!S)return;
  const s=await toBase64(blob);
  if(s.length>420000){AQ.toast('That voice message is too long. Keep it under a minute.');return}
  const mime=(blob.type||'audio/webm').slice(0,40);
  if(s.length<=100000)S.send('voice',{m:mime,u:s,d:ms});
  else{const id=AQ.rid(8),n=Math.ceil(s.length/100000);for(let i=0;i<n;i++)S.send('chunk',{id,i,n,kind:'voice',m:mime,dur:ms,d:s.slice(i*100000,(i+1)*100000)})}
  chat.addVoice(selfWho(),blob,ms,true);
}
function start(){
  if(S)return;
  const cur=AQ.state().cur;
  cur.liveRoom=AQ.rid(24);cur.liveHost=true;cur.liveSeeded=false;AQ.save();
  connect(cur.liveRoom,true);
  copyLink();
}
function copyLink(){
  if(!S)return;
  const url=link(S.room);
  const done=()=>AQ.toast('Live link copied. Anyone with it can edit with you.');
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(done,()=>AQ.toast(url));else AQ.toast(url);
}

function boot(){
  chat=createChat(AQ,{sendText,sendVoice});
  ui=createUI(AQ,{session:()=>S,count,link:()=>S?link(S.room):'',start,leave:()=>leave(true),copy:copyLink});
  AQ.hooks.changed=()=>{if(S&&S.synced&&!S.applying)S.pushLocal()};
  AQ.hooks.enter=()=>{
    const cur=AQ.state().cur;
    if(S&&(!cur||S.room!==cur.liveRoom))leave(false);
    if(!S&&cur&&ROOM_RE.test(cur.liveRoom||''))connect(cur.liveRoom,!!cur.liveHost);
    ui.render();
  };
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S&&S.synced)S.send('req',{sv:b64(Y.encodeStateVector(S.doc))})});
  const m=location.search.match(/[?&]live=([A-Za-z0-9]{16,32})(?:&|$)/);
  if(m){
    const cur=AQ.state().cur;
    if(cur&&cur.liveRoom!==m[1]){
      try{if((cur.notes||'').trim()||(cur.objs||[]).length)localStorage.setItem('aq_draft_backup',JSON.stringify(cur))}catch{}
      AQ.newCanvas();
      const c=AQ.state().cur;c.liveRoom=m[1];c.liveHost=false;AQ.save();
    }
    AQ.go('app','keep');
  }
}
if(AQ&&Y&&AQ.rt&&AQ.rt())boot();
