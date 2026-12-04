// Live editing: two or more people edit the same canvas and see each other's changes right away.
// Notes, sketch, title and plan are shared through a CRDT (Yjs) so edits merge instead of overwriting.
import {ROOM_RE,b64,unb64,clip,safeColor} from './util.js';
import {openChannel} from './channel.js';
import {bindText} from './text.js';
import {bindObjs} from './objs.js';
import {createCursors} from './cursors.js';
import {createTextCursors} from './textcursors.js';
import {createUI} from './ui.js';
import {cleanPeer} from './validate.js';
import {createChat} from './chat.js';
import {createHistory,cleanMsg} from './history.js';
import {createAssistant,ASK_RE} from './assistant.js';
import {detect} from './nudge.js';
import {createInbox} from './inbox.js';
import {createWho} from './who.js';
import {toBase64} from '../voice/stt.js';

const AQ=window.AQ,Y=window.Y;
const MAX_B64=500000,CHUNK=100000;
let S=null; // the active live session, if any
let ui={render(){}};
let chat={setActive(){},reset(){},addText(){},addVoice(){},setHistory(){},addEvent(){}};
const uid=(()=>{try{let u=localStorage.getItem('aq_uid');if(!u){u=AQ.rid(10);localStorage.setItem('aq_uid',u)}return u}catch{return AQ.rid(10)}})();
const B64_RE=/^[A-Za-z0-9+/]+={0,2}$/;

// invite links go through join.html so pasted links preview as "Join my meeting on Marrow"
const link=(room,m)=>location.origin+location.pathname.replace(/[^/]*$/,'')+'join.html?live='+room+(m==='view'||m==='comment'?'&m='+m:'');
const count=()=>S?Math.max(1,S.peerCount):0;
function status(t){AQ.setStatus(t)}

// Remember which live room belongs to which canvas, so opening it again from the dashboard resumes the session
// instead of making you start and share a new one. Only ending the session on purpose forgets it.
const LK='aq_live_rooms';
const liveMap=()=>{try{return JSON.parse(localStorage.getItem(LK)||'{}')||{}}catch{return{}}};
const putMap=m=>{try{localStorage.setItem(LK,JSON.stringify(m))}catch{}};
function rememberLive(){
  const cur=AQ.state().cur;if(!cur||!cur.id||!cur.liveRoom||!ROOM_RE.test(cur.liveRoom))return;
  const m=liveMap();if(m[cur.id]&&m[cur.id].r===cur.liveRoom)return;
  m[cur.id]={r:cur.liveRoom,h:!!cur.liveHost,m:cur.liveMode||''};putMap(m);
}
function forgetLive(room){const m=liveMap();let ch=false;Object.keys(m).forEach(k=>{if(m[k]&&m[k].r===room){delete m[k];ch=true}});if(ch)putMap(m)}
function restoreLive(){
  const cur=AQ.state().cur;if(!cur||cur.liveRoom||!cur.id)return;
  const e=liveMap()[cur.id];if(e&&ROOM_RE.test(e.r)){cur.liveRoom=e.r;cur.liveHost=!!e.h;cur.liveMode=e.m||'';AQ.save()}
}
const cleanRole=r=>(r==='edit'||r==='comment'||r==='view')?r:'';
function cleanRoles(o){const r={};if(o&&typeof o==='object'&&!Array.isArray(o))Object.keys(o).slice(0,60).forEach(k=>{if(/^[A-Za-z0-9]{6,20}$/.test(k)&&(cleanRole(o[k])||o[k]==='none'))r[k]=o[k]});return r}
function connect(room,isHost){
  const st=AQ.state();
  // the same tab keeps its key across reloads, so a role the host gave it still applies
  let key='';try{key=sessionStorage.getItem('aq_lk_'+room)||''}catch{}
  if(!/^[A-Za-z0-9]{6,20}$/.test(key)){key=AQ.rid(10);try{sessionStorage.setItem('aq_lk_'+room,key)}catch{}}
  const color=AQ.colorFor(key);
  const name=clip((st.me&&st.me.name)||('Guest '+key.slice(0,3)),24);
  // signed-in people are recorded as members of the room so teammates can leave them mentions and reminders
  try{const sb0=AQ.sb();if(sb0&&st.me)sb0.rpc('morrow_join_room',{p_room:room,p_name:name}).then(()=>{},()=>{})}catch{}
  const doc=new Y.Doc(),ytext=doc.getText('notes'),yobjs=doc.getMap('objs'),ymeta=doc.getMap('meta');
  const ta=AQ.$('#notes'),ti=AQ.$('#title');
  const linkMode=!isHost&&(st.cur&&(st.cur.liveMode==='view'||st.cur.liveMode==='comment'))?st.cur.liveMode:'edit';
  let mode=linkMode;
  const RANK={view:0,comment:1,edit:2};
  const savedRoles=(isHost&&st.cur&&st.cur.liveRoles)||{};
  const sess=S={room,isHost,mode,key,name,color,doc,ymeta,roles:cleanRoles(savedRoles.roles),def:cleanRole(savedRoles.def)||'edit',hostKey:isHost?key:'',people:[],synced:false,applying:false,planJson:'',peerCount:1,pending:[],flushT:0,chunks:{},reqT:0,reqN:0,
    t:bindText(ta,ytext,doc,'local'),o:bindObjs(AQ,doc,yobjs,'local')};
  const send=(k,d)=>sess.ch&&sess.ch.send(k,d);
  sess.send=send;
  // ---- per-person permissions: the host decides, everyone else follows (and ignores edits from people who may not edit)
  const roleOf=id=>id===sess.hostKey?'edit':(sess.roles[id]||sess.def||'edit');
  function myEffective(){
    if(isHost)return 'edit';
    const r=sess.roles[key]||sess.def||'edit';
    return RANK[r]<RANK[linkMode]?r:linkMode;   // a view-only link can never be widened by accident, only by the host naming you
  }
  function applyMode(m,quiet){
    if(m===mode)return;
    mode=m;sess.mode=m;
    if(sess.synced){ta.readOnly=m!=='edit';ti.readOnly=m!=='edit'}
    document.body.classList.toggle('ro-view',m!=='edit');
    if(!quiet)AQ.toast(m==='edit'?'The host gave you edit access.':m==='comment'?'The host changed you to comment only.':'The host changed you to view only.');
    if(m==='edit'&&sess.synced){try{sess.t.fromTextarea()}catch{}}
    if(AQ.hooks.permsChanged)AQ.hooks.permsChanged();
  }
  function saveRoles(){const c=AQ.state().cur;if(c&&isHost){c.liveRoles={roles:sess.roles,def:sess.def};AQ.save&&AQ.save()}}
  let rolesT=0;
  function broadcastRoles(){if(!isHost)return;clearTimeout(rolesT);rolesT=setTimeout(()=>{if(S===sess)send('roles',{roles:sess.roles,def:sess.def})},120)}
  function setRole(id,role){
    if(!isHost||id===key)return;
    if(role==='remove'){sess.roles[id]='none'}else{const r=cleanRole(role);if(!r)return;sess.roles[id]=r}
    saveRoles();broadcastRoles();ui.render();
  }
  function setDef(role){const r=cleanRole(role);if(!isHost||!r)return;sess.def=r;saveRoles();broadcastRoles();ui.render()}
  AQ.hooks.liveWho=()=>({isHost,def:sess.def,people:sess.people.map(p=>({id:p.id,name:p.name,color:p.color,host:p.id===sess.hostKey,me:p.id===key,role:p.id===sess.hostKey?'edit':(sess.roles[p.id]==='none'?'view':(sess.roles[p.id]||(p.lm&&RANK[p.lm]<RANK[sess.def||'edit']?p.lm:'')||sess.def||'edit'))}))});
  AQ.hooks.liveSetRole=setRole;AQ.hooks.liveSetDef=setDef;
  AQ.hooks.liveSend=send;AQ.hooks.liveMode=()=>mode;AQ.hooks.liveHost=()=>isHost;AQ.hooks.liveKey=()=>key;AQ.hooks.liveMe=()=>({name,color});AQ.hooks.liveActive=()=>!!S;AQ.hooks.liveEvent=text=>logEvent(text);
  AQ.hooks.liveSummary=text=>{
    const id=AQ.rid(10),at=Date.now(),t=String(text||'').slice(0,1600);
    chat.addText({name:'Marrow AI',color:'#16803c'},t,false,{id,at});
    send('sum',{id,at,t});sess.hist.add({id,at,u:'ai',n:'Marrow AI',c:'#16803c',t});
    chat.open&&chat.open();
  };
  sess.cursors=createCursors(AQ,send);
  sess.detach=sess.cursors.attach(AQ.$('#cv'));
  sess.tc=createTextCursors(AQ,Y,doc,ytext,send);
  AQ.hooks.drawRemote=cx=>{if(S)S.cursors.drawRemote(cx)};

  // send big payloads in pieces (realtime messages have a size limit)
  function sendBig(kind,u8){
    const s=b64(u8);
    if(s.length<=CHUNK){send(kind,{u:s});return}
    const id=AQ.rid(8),n=Math.ceil(s.length/CHUNK);
    for(let i=0;i<n;i++)send('chunk',{id,i,n,kind,d:s.slice(i*CHUNK,(i+1)*CHUNK)});
  }
  function logEvent(text){
    const m={id:AQ.rid(10),at:Date.now(),u:uid,n:name,c:color,e:text};
    send('evt',{id:m.id,at:m.at,u:uid,e:text});chat.addEvent({name,color},text,m.at,m.id,true);sess.hist.add(m);
  }
  doc.on('update',(u,origin)=>{
    if(origin!=='local')return;
    clearTimeout(sess.snapT);sess.snapT=setTimeout(()=>{if(S===sess)sess.hist.saveState(Y.encodeStateAsUpdate(doc))},4000);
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
  const later={};
  function evLater(key,ms,text){clearTimeout(later[key]);later[key]=setTimeout(()=>{if(S===sess)logEvent(text)},ms)}
  function becomeSynced(){
    if(sess.synced)return;
    sess.synced=true;clearInterval(sess.reqT);
    ta.readOnly=mode!=='edit';ti.readOnly=mode!=='edit';document.body.classList.toggle('ro-view',mode!=='edit');
    refreshUI();sess.lastNotes=ta.value;sess.lastCount=AQ.state().objs.length;logEvent('joined');status('Live');ui.render();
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
      if(pj!==sess.planJson){sess.planJson=pj;sess.ymeta.set('plan',pj);evLater('plan',4000,'updated the plan')}
    },'local');
  }
  function pushLocal(){
    if(mode!=='edit')return;
    sess.t.fromTextarea();syncMeta();sess.o.push();
    if(ta.value!==sess.lastNotes){sess.lastNotes=ta.value;evLater('notes',15000,'edited the notes')}
    const c=AQ.state().objs.length;if(c!==sess.lastCount){sess.lastCount=c;evLater('sketch',8000,'changed the sketch')}
  }
  sess.pushLocal=pushLocal;

  function seed(){pushLocal();becomeSynced()}
  function requestState(){send('req',{sv:b64(Y.encodeStateVector(doc))})}

  function onMessage(p){
    const who={id:clip(p.f,40),name:clip(p.n,24)||'Guest',color:safeColor(p.c,'#16803c')};
    switch(p.k){
      case 'roles':{
        if(sess.isHost||!who.id)break;
        if(!sess.hostKey){sess.pendingRoles={from:who.id,p};break}   // host not known yet: hold it until presence says who the host is
        if(who.id!==sess.hostKey)break;   // only the host can set roles
        sess.roles=cleanRoles(p.roles);sess.def=cleanRole(p.def)||'edit';
        if(sess.roles[key]==='none'){AQ.toast('The host removed you from this session.');forgetLive(room);leave(false);break}
        applyMode(myEffective());ui.render();break}
      case 'upd':if(roleOf(who.id)!=='edit')break;if(applyRemote(p.u)&&!sess.synced&&!sess.isHost)becomeSynced();break;
      case 'chunk':{
        if(p.kind!=='res'&&p.kind!=='voice'&&roleOf(who.id)!=='edit')break;
        if(typeof p.id!=='string'||p.id.length>16||!(p.n>0&&p.n<=40)||!(p.i>=0&&p.i<p.n)||typeof p.d!=='string'||p.d.length>CHUNK+10)return;
        const c=sess.chunks[p.id]||(sess.chunks[p.id]={n:p.n,parts:{},kind:p.kind,m:p.m,dur:p.dur,meta:{id:p.id2,at:p.at,u:p.u}});
        c.parts[p.i]=p.d;
        if(Object.keys(c.parts).length===c.n){
          let s='';for(let i=0;i<c.n;i++)s+=c.parts[i]||'';
          delete sess.chunks[p.id];
          if(c.kind==='voice')onVoice(who,c.m,s,c.dur,c.meta);
          else if(applyRemote(s)&&(c.kind==='res'||!sess.synced))becomeSynced();
        }
        break;
      }
      case 'req':
        if(isHost)broadcastRoles();
        if(sess.synced&&typeof p.sv==='string'&&p.sv.length<20000){
          try{sendBig('res',Y.encodeStateAsUpdate(doc,unb64(p.sv)))}catch{}
          if(AQ.hooks.cmtAll)setTimeout(()=>AQ.hooks.cmtAll(),300);
        }
        break;
      case 'res':if(applyRemote(p.u))becomeSynced();break;
      case 'chat':{const m=cleanMsg({id:p.id,at:p.at,u:p.u,n:who.name,c:who.color,t:p.t});if(m){sess.hist.note(m);chat.addText(who,m.t,false,{id:m.id,at:m.at});noteRecent(who.name,m.t);nudge(who.name,m.t,false);notifyMention(who.name,m.t)}break}
      case 'voice':onVoice(who,p.m,p.u,p.d,p);break;
      case 'evt':{const m=cleanMsg({id:p.id,at:p.at,u:p.u,n:who.name,c:who.color,e:p.e});if(m){sess.hist.note(m);chat.addEvent(who,m.e,m.at,m.id,false)}break}
      case 'sum':{
        const m=cleanMsg({id:p.id,at:p.at,u:'ai',n:'Marrow AI',c:'#16803c',t:p.t});
        if(m){sess.hist.note(m);chat.addText({name:'Marrow AI',color:'#16803c'},m.t,false,{id:m.id,at:m.at});if(AQ.hooks.callSumSeen)AQ.hooks.callSumSeen();notifyMention('Marrow AI',m.t);chat.open&&chat.open()}
        break}
      case 'cmt':if(roleOf(who.id)==='view')break;if(AQ.hooks.onCmt)AQ.hooks.onCmt(p,who);break;
      case 'cur':sess.cursors.onCursor(p,who);break;
      case 'tcur':sess.tc.onMessage(p,who);break;
      case 'chi':case 'chere':case 'sig':case 'cstate':case 'cbye':case 'cap':case 'crelay':case 'aud':case 'vf':if(AQ.hooks.callMessage)AQ.hooks.callMessage(p,who);break;
      case 'stk':sess.cursors.onStroke(p,who);break;
      case 'bye':
        if(p.host===true&&!sess.isHost&&who.id===sess.hostKey){AQ.toast('The host ended the live session. You keep a copy of this canvas.');leave(false)}
        break;
    }
  }
  function onVoice(who,mime,b64s,ms,meta){
    const type=(String(mime||'').match(/^audio\/(webm|ogg|mp4|mpeg|wav)/)||[])[0];
    if(!type||typeof b64s!=='string'||b64s.length>420000||!B64_RE.test(b64s))return;
    const m=cleanMsg({id:meta&&(meta.vid||meta.id2||meta.id),at:meta&&meta.at,u:meta&&meta.u,n:who.name,c:who.color,v:1,d:ms,m:type});
    if(m)sess.hist.note(m);
    try{chat.addVoice(who,new Blob([unb64(b64s)],{type}),Math.min(Number(ms)||0,120000),false,m?{id:m.id,at:m.at}:{})}catch{}
  }
  function onPresence(state){
    const list=[];
    Object.keys(state||{}).forEach(k=>(state[k]||[]).forEach(p=>{
      const c=cleanPeer(p);if(c&&c.id&&!list.some(x=>x.id===c.id))list.push({id:c.id,name:c.name,host:c.host,lm:(p&&(p.lm==='view'||p.lm==='comment'))?p.lm:'',color:safeColor(p&&p.color,AQ.colorFor(c.id))});
    }));
    sess.peerCount=list.length;sess.peerNames=list.map(x=>x.name);
    // the host is the first person who says so; later claims are ignored
    if(!sess.hostKey){const h=list.find(x=>x.host);if(h){sess.hostKey=h.id;const pr=sess.pendingRoles;if(pr&&pr.from===h.id){sess.pendingRoles=null;setTimeout(()=>{if(S===sess)onMessage(Object.assign({f:pr.from},pr.p))},0)}}}
    sess.people=list;
    if(isHost){
      Object.keys(sess.roles).forEach(id=>{if(sess.roles[id]==='none'&&!list.some(x=>x.id===id))delete sess.roles[id]});
      broadcastRoles();
    }
    AQ.setPresence(list,sess.key);
    ui.render();
  }
  sess.ch=openChannel(AQ.rt(),room,{key,name,color,host:isHost,lm:linkMode==='edit'?'':linkMode},{
    onMessage,onPresence,
    onStatus(s){
      if(s==='SUBSCRIBED'){
        if(!sess.synced){
          const begin=()=>{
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
          };
          if(isHost&&!AQ.state().cur.liveSeeded)begin();
          else sess.hist.loadState().then(u=>{
            if(S!==sess||sess.synced)return;
            if(u&&applyRemote(b64(u))){becomeSynced();requestState()}else begin();
          }).catch(begin);
        }else requestState();
      }else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'){status('Live connection lost · retrying')}
    }
  });
  if(!isHost){ta.readOnly=true;ti.readOnly=true}
  sess.hist=createHistory(AQ,room);
  chat.setActive(true);if(AQ.hooks.callActive)AQ.hooks.callActive(true);
  sess.hist.load().then(l=>{if(S===sess)chat.setHistory(l)});
  ui.render();
  return sess;
}

function leave(announce){
  const s=S;if(!s)return;
  if(announce&&s.isHost)s.send('bye',{host:true});
  try{if(s.synced){s.send('evt',{id:AQ.rid(10),at:Date.now(),u:uid,e:'left'});s.hist.add({id:AQ.rid(10),at:Date.now(),u:uid,n:s.name,c:s.color,e:'left'});s.hist.saveState(Y.encodeStateAsUpdate(s.doc));s.hist.flushNow()}}catch{}
  S=null;
  clearInterval(s.reqT);clearTimeout(s.flushT);
  try{s.detach()}catch{}
  try{s.tc.destroy()}catch{}
  try{s.ch.close()}catch{}
  try{s.t.destroy()}catch{}
  try{s.doc.destroy()}catch{}
  AQ.hooks.drawRemote=null;chat.setActive(false);chat.reset();chat.setSolo(true);if(AQ.hooks.callActive)AQ.hooks.callActive(false);AQ.hooks.liveSend=null;AQ.hooks.liveEvent=null;AQ.hooks.liveSummary=null;
  AQ.$('#notes').readOnly=false;AQ.$('#title').readOnly=false;document.body.classList.remove('ro-view');AQ.hooks.liveMode=null;AQ.hooks.liveHost=null;
  const cur=AQ.state().cur;
  if(cur&&cur.liveRoom===s.room){delete cur.liveRoom;delete cur.liveHost;delete cur.liveSeeded;delete cur.liveMode}
  if(announce)forgetLive(s.room);
  AQ.setPresence([],null);
  AQ.setStatus('');AQ.save();AQ.draw();ui.render();
}

function selfWho(){return {name:S.name,color:S.color}}
const firstName=n=>String(n||'').trim().split(/\s+/)[0].toLowerCase();
const mentionsMe=t=>{const f=firstName(S&&S.name);return !!f&&new RegExp('@'+f.replace(/[^\p{L}\p{N}_-]/gu,'')+'(?![\\p{L}\\p{N}_-])','iu').test(t)};
function notifyMention(who,text){if(mentionsMe(text)){if(AQ.sound)AQ.sound('mention');AQ.toast(who+' mentioned you in the chat')}}
function rpcNotify(to,kind,text,due){
  const st=AQ.state(),sb=AQ.sb&&AQ.sb();
  if(!sb||!st.me||!S)return false;
  try{sb.rpc('morrow_notify',{p_room:S.room,p_to:to,p_kind:kind,p_text:String(text).slice(0,280),p_due:due||new Date().toISOString(),p_by:S.name}).then(()=>{},()=>{})}catch{return false}
  return true;
}
function notifyOffline(to,text){rpcNotify(to,'mention',S.name+': '+text)}
function setReminder(to,text,at){
  if(!AQ.state().me){AQ.toast('Sign in to use reminders.');return false}
  const d=new Date(at);if(isNaN(d)||d.getTime()<Date.now()-60000)return false;
  const me1=firstName(S&&S.name),who=firstName(to);
  return rpcNotify(!who||who===me1?'':to,'reminder',text,d.toISOString());
}
let assistant=null;
const recentMsgs=[];
function noteRecent(n,t){recentMsgs.push(n+': '+String(t).slice(0,300));while(recentMsgs.length>14)recentMsgs.shift()}
function nudge(name,t,mine){
  if(!S||ASK_RE.test(t)||(name==='Marrow AI'||name==='Morrow AI')||(S.mode&&S.mode!=='edit'))return;
  const f=firstName(name),s=detect(t,name.split(/\s+/)[0]);if(!s)return;
  chat.suggest(s,x=>{
    if(x.kind==='remind'){assistant&&assistant.ask('@marrow '+x.text);return}
    const it={a:[],d:[],b:[]};
    if(x.kind==='action')it.a.push({task:x.text,owner:x.owner||'',due:x.due||''});else if(x.kind==='decision')it.d.push(x.text);else it.b.push(x.text);
    const n=assistant?assistant.addItems(it):0;
    AQ.toast(n?'Added to the plan: '+x.text.slice(0,50):'Already in the plan.');
  });
}
function soloName(){const m=AQ.state().me;return (m&&m.name)||'You'}
function sendText(t){
  if(!S){ // no live session: the chat is a private line to Marrow AI
    chat.addText({name:soloName(),color:'#16803c'},t,true,{id:AQ.rid(10),at:Date.now()});
    noteRecent(soloName(),t);
    if(assistant)assistant.ask('@marrow '+t.replace(ASK_RE,'$1'));
    return;
  }
  const m={id:AQ.rid(10),at:Date.now(),u:uid,n:S.name,c:S.color,t};
  S.send('chat',{id:m.id,at:m.at,u:uid,t});chat.addText(selfWho(),t,true,{id:m.id,at:m.at});S.hist.add(m);
  noteRecent(S.name,t);nudge(S.name,t,true);
  if(!ASK_RE.test(t)){ // @names who are not here right now get it in their inbox
    const here=(S.peerNames||[]).map(x=>firstName(x)),seen=new Set();
    (t.match(/@[\p{L}\p{N}_-]+/gu)||[]).forEach(x=>{const n=x.slice(1).toLowerCase();if(seen.has(n)||here.includes(n)||n===firstName(S.name))return;seen.add(n);notifyOffline(x.slice(1),t)});
  }
  if(assistant&&assistant.isAsk(t))assistant.ask(t);
}
async function sendVoice(blob,ms){
  if(!S)return;
  const sess=S,s=await toBase64(blob),id=AQ.rid(14),at=Date.now();
  if(s.length>420000){AQ.toast('That voice message is too long. Keep it under 30 seconds.');return}
  const mime=(blob.type||'audio/webm').slice(0,40),meta={vid:id,at,u:uid};
  if(s.length<=100000)sess.send('voice',Object.assign({m:mime,u:s,d:ms,id2:id,uid:uid},{at,u:s,vid:id}));
  else{const cid=AQ.rid(8),n=Math.ceil(s.length/100000);for(let i=0;i<n;i++)sess.send('chunk',{id:cid,i,n,kind:'voice',m:mime,dur:ms,id2:id,at,d:s.slice(i*100000,(i+1)*100000)})}
  chat.addVoice(selfWho(),blob,ms,true,{id,at});
  const saved=await sess.hist.saveAudio(id,s,mime,ms);
  if(saved)sess.hist.add({id,at,u:uid,n:sess.name,c:sess.color,v:1,d:ms,m:mime.match(/^audio\/(webm|ogg|mp4|mpeg|wav)/)?mime.match(/^audio\/(webm|ogg|mp4|mpeg|wav)/)[0]:'audio/webm'});
  else AQ.toast('Sent live. It was too long to save for later.');
}
function start(){
  if(S)return;
  const cur=AQ.state().cur;
  cur.liveRoom=AQ.rid(24);cur.liveHost=true;cur.liveSeeded=false;AQ.save();
  connect(cur.liveRoom,true);
  copyLink();
}
function copyLink(m){
  if(!S)return;
  m=m==='view'||m==='comment'?m:'';
  const url=link(S.room,m);
  const done=()=>AQ.toast(m==='view'?'View-only link copied.':m==='comment'?'Comment-only link copied.':'Live link copied. Anyone with it can edit with you.');
  const fb=()=>{if(AQ.hooks.openShare)AQ.hooks.openShare();else AQ.toast(url)};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(url).then(done,fb);else fb();
}

function boot(){
  assistant=createAssistant(AQ,{solo:()=>!S,typing:on=>chat.typing&&chat.typing(on),post:t=>{noteRecent('Marrow AI',t);if(S&&AQ.hooks.liveSummary)AQ.hooks.liveSummary(t);else{chat.addText({name:'Marrow AI',color:'#16803c'},t,false,{id:AQ.rid(10),at:Date.now()});chat.open&&chat.open()}},people:()=>(S&&S.peerNames||[]).filter(n=>n!==(S&&S.name)),myName:()=>S?S.name:soloName(),canEdit:()=>!S||S.mode==='edit',recent:()=>recentMsgs.join('\n'),remind:setReminder,notify:notifyOffline});
  createInbox(AQ);
  createWho(AQ);
  chat=createChat(AQ,{sendText,sendVoice,myName:()=>S?S.name:'',uid:()=>uid,fetchAudio:id=>S.hist.fetchAudio(id)});
  ui=createUI(AQ,{session:()=>S,count,link:m=>S?link(S.room,m):'',start,leave:()=>leave(true),copy:copyLink});
  AQ.hooks.liveApi={session:()=>S,count,link:m=>S?link(S.room,m):'',start,leave:()=>leave(true),copy:copyLink};
  AQ.hooks.changed=()=>{if(S&&S.synced&&!S.applying)S.pushLocal()};
  AQ.hooks.enter=()=>{
    const cur=AQ.state().cur;
    restoreLive();
    if(S&&(!cur||S.room!==cur.liveRoom))leave(false);
    if(!S&&cur&&ROOM_RE.test(cur.liveRoom||''))connect(cur.liveRoom,!!cur.liveHost);
    if(!S){chat.reset();chat.setSolo(true)}
    ui.render();
  };
  setInterval(rememberLive,2500);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S&&S.synced)S.send('req',{sv:b64(Y.encodeStateVector(S.doc))})});
  const m=location.search.match(/[?&]live=([A-Za-z0-9]{16,32})(?:&|$)/);
  const pm=(location.search.match(/[?&]m=(view|comment)(?:&|$)/)||[])[1]||'';
  if(m){
    const cur=AQ.state().cur;
    if(cur&&cur.liveRoom!==m[1]){
      try{if((cur.notes||'').trim()||(cur.objs||[]).length)localStorage.setItem('aq_draft_backup',JSON.stringify(cur))}catch{}
      AQ.newCanvas();
      const c=AQ.state().cur;c.liveRoom=m[1];c.liveHost=false;c.liveMode=pm;AQ.save();
    }
    AQ.go('app','keep');
  }
}
if(AQ&&Y&&AQ.rt&&AQ.rt())boot();
