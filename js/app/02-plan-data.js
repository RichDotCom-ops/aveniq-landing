"use strict";
/* ---------- safe string + plan normalization ---------- */
function toStr(x){
  if(x==null)return'';
  var t=typeof x;
  if(t==='string')return x;
  if(t==='number'||t==='boolean')return String(x);
  if(t==='object'){
    if(typeof x.t==='string')return x.t;
    if(typeof x.task==='string')return x.task;
    if(typeof x.text==='string')return x.text;
    if(typeof x.label==='string')return x.label;
    if(typeof x.title==='string')return x.title;
    if(typeof x.name==='string')return x.name;
    return'';
  }
  return'';
}
function esc(s){return toStr(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function ic(n){return'<svg class="i"><use href="#i-'+n+'"/></svg>'}
function ownerToStr(v){
  if(v==null)return'';
  if(typeof v==='string')return v.trim().replace(/^@/,'');
  if(Array.isArray(v))return v.map(ownerToStr).filter(Boolean).join(', ');
  if(typeof v==='object'){
    if(typeof v.name==='string')return v.name.trim().replace(/^@/,'');
    if(typeof v.handle==='string')return v.handle.trim().replace(/^@/,'');
    if(typeof v.id==='string')return v.id.trim();
  }
  return'';
}
function extractMentions(s){return (toStr(s).match(/@([A-Za-z0-9_.-]+)/g)||[]).map(function(m){return m.replace(/^@/,'')})}
function cleanItem(raw){
  if(raw==null)return null;
  var t='',o=[],s=[],done=false,who='',due='',priority='',m=false;
  if(typeof raw==='string'){t=raw}
  else if(typeof raw==='object'){
    t=toStr(raw.t!=null?raw.t:(raw.task!=null?raw.task:(raw.text!=null?raw.text:(raw.label!=null?raw.label:raw.title))));
    if(Array.isArray(raw.o))o=raw.o.map(function(v){return toStr(v).replace(/^@/,'')}).filter(Boolean);
    if(Array.isArray(raw.owners))o=o.concat(raw.owners.map(ownerToStr).filter(Boolean));
    who=ownerToStr(raw.who!=null?raw.who:(raw.owner!=null?raw.owner:''));
    if(!who&&o.length)who=o[0];
    if(Array.isArray(raw.s))s=raw.s.map(toStr).filter(Boolean);
    due=toStr(raw.due);
    priority=toStr(raw.priority);
    done=!!raw.done;m=!!raw.m;
  }else{t=toStr(raw)}
  var mentions=extractMentions(t);
  if(mentions.length){o=o.concat(mentions);t=t.replace(/@[A-Za-z0-9_.-]+/g,'')}
  var seenO={};o=o.filter(function(x){var k=String(x).toLowerCase();if(!k||seenO[k])return false;seenO[k]=1;return true});
  if(!who&&o.length)who=o[0];
  t=toStr(t).replace(/\s+/g,' ').trim();
  if(!t&&!o.length&&!s.length)return null;
  var it={t:t,o:o,s:s,done:done,who:who,due:due,priority:priority};if(m)it.m=true;return it;
}
function cleanList(arr){
  if(!Array.isArray(arr))return [];
  var out=[],seen={};
  arr.forEach(function(raw){var it=cleanItem(raw);if(!it)return;var k=(it.t||'').toLowerCase()+'|'+it.o.join(',')+'|'+it.who;if(seen[k])return;seen[k]=1;out.push(it)});
  return out;
}
function sanitizePlan(P){
  if(!P||typeof P!=='object')return null;
  var dIn=Array.isArray(P.d)?P.d:(Array.isArray(P.decisions)?P.decisions:[]);
  var aIn=Array.isArray(P.a)?P.a:(Array.isArray(P.actions)?P.actions:(Array.isArray(P.tasks)?P.tasks:[]));
  var bIn=Array.isArray(P.b)?P.b:(Array.isArray(P.blockers)?P.blockers:(Array.isArray(P.risks)?P.risks:[]));
  var fIn=Array.isArray(P.f)?P.f:(Array.isArray(P.flow)?P.flow:[]);
  return{d:cleanList(dIn),a:cleanList(aIn),b:cleanList(bIn),f:fIn.map(toStr).filter(Boolean),skip:typeof P.skip==='number'?P.skip:0,sum:toStr(P.sum!=null?P.sum:(P.summary!=null?P.summary:'')),ai:P.ai?1:0};
}

var SB_URL='https://lgqqfnxpvefjwcqyvmxw.supabase.co',
    SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxncXFmbnhwdmVmandjcXl2bXh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNjE2MDAsImV4cCI6MjExMTgzNzYwMH0.zGf01C-BU1qDnUVNrArGkNNe87Gqshq-MJepZTR-Tsw',
    sb=null,sbA=null;
try{sb=window.supabase.createClient(SB_URL,SB_KEY,{realtime:{params:{eventsPerSecond:40}}});sbA=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})}catch(e){}
if(!sbA)sbA=sb;

var T='aveniq_cv_canvases',me=null,cur,view='landing',mode='login',tool='pen',brush=2.5,objs=[],dr=null,dpr=1,
    armed={},cloudT=0,saving=null,pend=0,retryN=0,warned=0,retryT=0,autoT=0,raf=0,inkc='',autoOn=g('aq_auto',false),tab='notes',
    persistT=0,isFs=false,fsPrevTab='sketch',
    vx=0,vy=0,vscale=1,MINSCALE=.25,MAXSCALE=4,
    pan=null,spaceDown=false;
