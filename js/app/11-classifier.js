"use strict";
/* ---------- classifier ---------- */
var KD=/\b(decid(?:ed|e)?|decision|agreed?|approved?|confirmed?|going with|settled|signed off)\b/i,
    KB=/\b(block(?:ed|er)?|stuck|waiting on|delay(?:ed)?|depends on|risk|risks|concern|concerns|objection|objections|outage|failing|broken|no access|missing)\b/i,
    KA=/\b(todo|to-do|action|actions|action item|need to|needs to|should|must|have to|follow up|assign(?:ed)?|owner)\b/i,
    VB=/^(build|fix|send|review|call|update|create|write|schedule|prepare|add|set up|finish|ship|launch|test|deploy|check|email|plan|design|draft|book|share|ask|talk|meet|make|move|clean|remove|merge|publish|submit|confirm|research|migrate|document|investigate)\b/i,
    PF=/^\s*(decisions?|decided|actions?|action items?|todo|todos|tasks?|blockers?|blocked|risks?|concerns?|objections?)\s*[:\-–]\s*(.+)/i;
function tidy(r,act){r=toStr(r).replace(/\b(um+|uh+|you know|basically|actually|i guess|kind of|sort of)\b,?\s*/gi,'').replace(/\s+/g,' ').trim();if(act)r=r.replace(/^(?:(?:ok|okay|so|and|also|then|but),?\s+)*(?:(?:we|i|you|someone|they)\s+)?(?:(?:need|needs|have|has|got|gotta|should|must|will)\s+(?:to\s+)?|let['’]?s\s+)/i,'');r=r.replace(/[.!\s]+$/,'');return r.charAt(0).toUpperCase()+r.slice(1)}
function cls(r){if(KD.test(r))return'd';if(KB.test(r))return'b';if(KA.test(r)||VB.test(tidy(r,1))||/@\w/.test(r))return'a';return null}
function organizeLocal(shapes,flows,old){
  var P={d:[],a:[],b:[],f:flows,skip:0},seen={},used={},lines=$('#notes').value.replace(/([.!?])\s+/g,'$1\n').replace(/;\s+/g,'\n').split('\n');
  function add(raw,tag){
    var r=toStr(raw).replace(/^\s*(?:[-*•]|\d+[.)]|\[[ xX]?\]|☐)\s*/,'').trim();
    if(r.length<3||/^(decisions?|actions?|todos?|tasks?|blockers?|risks?|concerns?|objections?)\s*[:\-–]?\s*$/i.test(r))return;
    var m=r.match(PF),ty;if(m){var k=m[1].toLowerCase();if(/^decision/.test(k)||k==='decided')ty='d';else if(/^block|^risk|^concern|^objection/.test(k))ty='b';else ty='a';r=m[2]}else ty=cls(r);
    if(!ty){if(!tag){P.skip++;return}ty='a'}
    var o=r.match(/@\w+/g)||[];var t=tidy(r.replace(/@\w+/g,''),ty==='a')||r;
    var key=ty+t.toLowerCase();if(seen[key])return;seen[key]=1;
    var s=tag?[toStr(tag)]:shapes.filter(function(x){var l=toStr(x.l).toLowerCase().replace(/[^\w\s]/g,'').trim();return l.length>2&&t.toLowerCase().indexOf(l)>-1}).map(function(x){used[x.l]=1;return toStr(x.l)});
    P[ty].push({t:t,o:o.map(function(v){return v.replace(/^@/,'')}),s:s,done:ty==='a'&&!!old[t.toLowerCase()]});
  }
  lines.forEach(function(l){add(l)});shapes.forEach(function(x){if(!used[x.l]&&!x.tpl)add(x.l,x.l)});return sanitizePlan(P);
}
var organizing=false;
function organize(q,noai){
  var raw=$('#notes').value.trim(),shapes=objs.filter(function(o){return o&&o.l&&o.t!=='pen'&&o.t!=='arrow'});
  if(!raw&&!shapes.length){if(!q)toast('Add some notes or shapes first');return Promise.resolve()}
  if(window.mtrack)mtrack('plan_made');
  var old={};(cur.plan?cur.plan.a:[]).forEach(function(x){if(x&&x.t)old[toStr(x.t).toLowerCase()]=!!x.done});
  function at(x,y){var b=null;shapes.forEach(function(s){var z=bb(s);var pad=24/vscale;if(x>=z[0]-pad&&x<=z[2]+pad&&y>=z[1]-pad&&y<=z[3]+pad)b=s});return b}
  var flows=[];objs.forEach(function(a){if(!a||a.t!=='arrow')return;var p=at(a.x,a.y),z=at(a.x2,a.y2);if(p&&z&&p!==z)flows.push(toStr(p.l)+' → '+toStr(z.l))});
  var before=planSnap();cur.plan=mergePlans(organizeLocal(shapes,flows,old),cur.plan);rp();persist();window.__planBefore=before;
  if(!noai)aiUpgrade(raw,shapes,flows,old,q);
  return Promise.resolve();
}
function aiUpgrade(raw,shapes,flows,old,q){
  if(organizing)return;organizing=true;
  var btn=$('#org'),snap=$('#notes').value+'|'+objs.length;
  btn.disabled=true;btn.classList.add('busy');
  var curTxt='';try{var cp=sanitizePlan(cur.plan);if(cp)curTxt=['Decisions','Actions','Blockers'].map(function(h,i){var l=cp[['d','a','b'][i]];return l.length?h+': '+l.map(function(x){return x.t+(x.o.length?' (@'+x.o.join(' @')+')':'')+(x.done?' [done]':'')}).join('; '):''}).filter(Boolean).join('\n')}catch(e){}
  var d0=new Date(),p2=function(n){return String(n).padStart(2,'0')},nowS=d0.getFullYear()+'-'+p2(d0.getMonth()+1)+'-'+p2(d0.getDate())+' '+p2(d0.getHours())+':'+p2(d0.getMinutes())+' ('+d0.toLocaleDateString([],{weekday:'long'})+')';
  var body=JSON.stringify({notes:raw.slice(0,6000),labels:shapes.map(function(x){return toStr(x.l)}),flow:flows,now:nowS,current:curTxt,transcript:(H.callTranscript?H.callTranscript():'')});
  function call(){
    var ac=window.AbortController?new AbortController():null,t=setTimeout(function(){if(ac)ac.abort()},25000);
    return (sb&&me?sb.auth.getSession().then(function(r){return r.data&&r.data.session?r.data.session.access_token:SB_KEY},function(){return SB_KEY}):Promise.resolve(SB_KEY)).then(function(tok){return fetch(SB_URL+'/functions/v1/aveniq-ai',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+tok},body:body,signal:ac?ac.signal:undefined})})
      .then(function(r){clearTimeout(t);return r.json().catch(function(){return{}}).then(function(j){j=j||{};j._s=r.status;return j})},function(e){clearTimeout(t);throw e});
  }
  var why='',lim='';
  call().then(function(j){if(j&&j.ok&&j.plan)return j;why=j&&(j.error||j.message)?toStr(j.error||j.message):'';if(j&&j.error==='limit'){lim=toStr(j.msg);return j}if(j&&(j._s===429||j._s>=500||!j._s))return new Promise(function(res){setTimeout(res,1800)}).then(call);return j})
  .then(function(j){if(!j||!j.ok||!j.plan){if(lim)why='';else if(j&&j._s===429)why='daily AI limit reached';else if(j&&(j.error||j.message))why=toStr(j.error||j.message);throw 0}if(snap!==$('#notes').value+'|'+objs.length)return;var pb=window.__planBefore||planSnap();cur.plan=mergePlans(sanitizePlan(j.plan),cur.plan);rp();persist();if(!q)toast('Plan organized with AI','Undo',planUndo(pb))})
  .catch(function(){if(lim){toast(lim);return}if(!q)toast('AI did not answer'+(why?' ('+why.slice(0,60)+')':'')+'. Showing the quick plan.')})
  .then(function(){organizing=false;btn.disabled=false;btn.classList.remove('busy')});
}
// Re-organizing must not throw away what people did by hand: ticked items, assigned owners and items added by Marrow AI.
function mergePlans(nw,old){
  old=sanitizePlan(old);if(!nw||!old)return nw;
  var norm=function(t){return toStr(t).toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()};
  var words=function(t){return norm(t).split(' ').filter(function(w){return w.length>2})};
  var same=function(a,b){var x=norm(a),y=norm(b);if(!x||!y)return false;if(x===y||x.indexOf(y)>-1||y.indexOf(x)>-1)return true;var A=words(a),B=words(b);if(A.length<2||B.length<2)return false;var n=0;A.forEach(function(w){if(B.indexOf(w)>-1)n++});return n/Math.min(A.length,B.length)>=.75};
  ['d','a','b'].forEach(function(k){
    var used=[];
    nw[k].forEach(function(it){
      var m=null;old[k].forEach(function(o,i){if(!m&&used.indexOf(i)<0&&same(it.t,o.t)){m=o;used.push(i)}});
      if(!m)return;
      if(m.done)it.done=true;
      if(m.who&&(!it.who||m.who!==(m.o||[])[0]))it.who=m.who;
      if(!it.due&&m.due)it.due=m.due;if(!it.priority&&m.priority)it.priority=m.priority;
      if(m.m)it.m=true;
    });
    old[k].forEach(function(o,i){if(used.indexOf(i)<0&&o.m&&!nw[k].some(function(it){return same(it.t,o.t)}))nw[k].push(o)});
  });
  nw.ai=nw.ai||old.ai;return nw;
}
function item(x){var it=cleanItem(x);return it||{t:'',o:[],s:[],done:false,who:'',due:'',priority:''}}
function chips(x){
  var o=(x.o||[]).map(function(v){return'<em>@'+esc(v)+'</em>'}).join('');
  var s=(x.s||[]).map(function(v){var l=toStr(v);return'<em class="sk">'+ic('pen')+' '+esc(l.toLowerCase()===toStr(x.t).toLowerCase()?'sketch':l)+'</em>'}).join('');
  var w=x.who&&x.who.toLowerCase()!==(x.o||[]).join(',').toLowerCase()?'<button class="who" data-who="'+esc(x.who)+'">@'+esc(x.who)+'</button>':'';
  var meta=(x.due?'<span class="meta">· due '+esc(x.due)+'</span>':'')+(x.priority?'<span class="meta">· '+esc(x.priority)+'</span>':'');
  return o+s+w+meta;
}
function assignBtn(x,i,sec){return'<button class="assign" data-assign="'+sec+':'+i+'">'+ic('plus')+' Assign</button>'}
function sec(title,c,l,ro){var I={d:'checkc',a:'list',b:'flag'}[c]||'list';return'<div class="ps '+c+'"><h4>'+ic(I)+title+'</h4>'+(l?'<ul>'+l+'</ul>':'<p class="empty">Nothing here.</p>')+(ro?'':'<button class="padd" data-add="'+c+'">'+ic('plus')+' Add</button>')+'</div>'}
function html(P,ro){
  P=sanitizePlan(P)||{d:[],a:[],b:[],f:[],skip:0,sum:''};
  function row(x,i,sec){return'<li><label><input type="checkbox" data-i="'+i+'" data-sec="'+sec+'"'+(x.done?' checked':'')+(ro?' disabled':'')+'> <span class="'+(x.done?'dn':'')+'">'+esc(x.t)+'</span></label>'+chips(x)+(ro?'':assignBtn(x,i,sec)+'<button class="pbtn" data-edit="'+sec+':'+i+'" aria-label="Edit">'+ic('pen')+'</button><button class="pbtn" data-del="'+sec+':'+i+'" aria-label="Delete">'+ic('trash')+'</button>')+'</li>'}
  return (P.sum?'<p class="sum">'+esc(P.sum)+'</p>':'')
    +sec('Decisions made','d',P.d.map(function(x,i){return row(x,i,'d')}).join(''),ro)
    +sec('Action items','a',P.a.map(function(x,i){return row(x,i,'a')}).join(''),ro)
    +sec('Blockers','b',P.b.map(function(x,i){return row(x,i,'b')}).join(''),ro)
    +(P.f.length?sec('Flow from sketch','a',P.f.map(function(f){return'<li>'+esc(f)+'</li>'}).join('')):'')
    +(P.skip?'<p class="empty">Skipped '+P.skip+' line'+(P.skip>1?'s':'')+' with no task, decision or blocker.</p>':'');
}
function rp(){cur.plan=sanitizePlan(cur.plan);$('#plan').innerHTML=cur.plan?html(cur.plan):'<p class="empty">Type or speak notes on the left, sketch in the middle, then hit <b>Organize Plan</b>.</p>'}
$('#plan').onchange=function(e){var i=e.target.dataset.i,sec=e.target.dataset.sec;if(i==null||!cur.plan)return;var arr=cur.plan[sec];if(!arr||!arr[i])return;arr[i].done=e.target.checked;rp();persist()};
function planSnap(){return JSON.stringify(cur.plan||null)}
function planUndo(s){return function(){try{cur.plan=sanitizePlan(JSON.parse(s))}catch(x){return}rp();persist()}}
// edit, delete and add plan items by hand
function planEdit(e){
  var dl=e.target.closest('[data-del]'),ed=e.target.closest('[data-edit]'),ad=e.target.closest('[data-add]');
  if(!dl&&!ed&&!ad||!cur.plan)return false;
  var snap=planSnap();
  if(dl){var p=dl.dataset.del.split(':'),arr=cur.plan[p[0]];if(!arr||!arr[+p[1]])return true;arr.splice(+p[1],1);rp();persist();toast('Item removed','Undo',planUndo(snap));return true}
  var li,sp,arr2,idx,sec2,it=null;
  if(ed){var q=ed.dataset.edit.split(':');sec2=q[0];idx=+q[1];arr2=cur.plan[sec2];if(!arr2||!arr2[idx])return true;li=ed.closest('li');sp=li.querySelector('label span');it=arr2[idx]}
  else{sec2=ad.dataset.add;arr2=cur.plan[sec2];if(!arr2)return true;ad.hidden=true;li=document.createElement('div');li.className='padd-row';ad.parentNode.insertBefore(li,ad)}
  var inp=document.createElement('input');inp.type='text';inp.className='pedit';inp.maxLength=160;inp.value=it?it.t:'';inp.placeholder=it?'':'New item';inp.setAttribute('aria-label','Item text');
  if(sp){sp.replaceWith(inp)}else li.appendChild(inp);
  var done=false;
  function commit(save){if(done)return;done=true;var v=inp.value.replace(/\s+/g,' ').trim();
    if(save&&v){if(it){if(v!==it.t){it.t=v}}else arr2.push({t:v,o:[],s:[],done:false,who:'',due:'',priority:'',m:true});rp();persist();if(!it)toast('Added','Undo',planUndo(snap))}
    else rp()}
  inp.onkeydown=function(k){if(k.key==='Enter'){k.preventDefault();commit(true)}if(k.key==='Escape')commit(false)};
  inp.onblur=function(){commit(true)};
  inp.focus();inp.select();
  return true;
}
$('#plan').onclick=function(e){
  if(planEdit(e))return;
  var a=e.target.closest('[data-assign]');
  if(a){var parts=a.dataset.assign.split(':'),sec=parts[0],idx=+parts[1];var arr=cur.plan&&cur.plan[sec];if(!arr||!arr[idx])return;var current=arr[idx].who||'';var name=window.prompt('Assign this to (name or @handle):',current);if(name==null)return;name=toStr(name).trim().replace(/^@/,'');arr[idx].who=name;rp();persist();toast(name?'Assigned to '+name:'Assignment cleared');return}
};
$('#org').onclick=function(){organize()};
function summary(){
  var P=cur.plan;if(!P)return'';P=sanitizePlan(P);
  var L=function(a,f){return a.length?a.map(f):['–']},T=function(x){return x.t+((x.o||[]).length?' ('+x.o.map(function(v){return'@'+v}).join(' ')+')':'')+(x.who?' @'+x.who:'')+(x.due?' (due '+x.due+')':'')},
      o=[$('#title').value.trim()||'Meeting summary'].concat(P.sum?[P.sum]:[]).concat(['','DECISIONS MADE'],L(P.d,function(x){return'- '+T(x)})).concat(['','ACTION ITEMS'],L(P.a,function(x){return(x.done?'[x] ':'[ ] ')+T(x)})).concat(['','BLOCKERS'],L(P.b,function(x){return'- '+T(x)}));
  if(P.f.length)o=o.concat(['','FLOW'],P.f.map(function(f){return'- '+f}));return o.join('\n');
}
function copy(t,m){function fb(){var a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy')}catch(e){}a.remove();toast(m)}if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){toast(m)},fb);else fb()}
$('#cs').onclick=function(){if(!cur.plan)organize();copy(summary(),'Summary copied.')};
