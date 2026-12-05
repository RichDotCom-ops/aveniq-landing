"use strict";
/* ---------- workspace ---------- */
function blank(){return{id:null,title:'',notes:'',objs:[],plan:null,comments:[]}}
function save(){cur.title=$('#title').value;cur.notes=$('#notes').value;if(window.mtrack&&cur.notes.trim().length>15)mtrack('notes_typed');cur.objs=objs;cur.upd=Date.now();sv('aq_draft',cur);tplShow()}
function persist(){save();clearTimeout(persistT);if(me&&sb&&(cur.id||saving)){if(saving)pend=1;else queue()}if(H.changed)H.changed()}
function changed(){persist();auto()}
function auto(){if(!autoOn||view!=='app')return;clearTimeout(autoT);autoT=setTimeout(function(){organize(1)},2500)}
function fill(){$('#title').value=cur.title||'';$('#notes').value=cur.notes||'';objs=cur.objs=cur.objs||[];cur.plan=sanitizePlan(cur.plan);rp();save();setStatus(cur.id&&me?'Saved':'');setTimeout(fit,30)}
function openApp(arg){
  if(arg==='new'||!arg){cur=blank();fill();return}
  if(arg==='keep'||arg==='draft'){fill();return}
  var c=dcache().filter(function(x){return x.id===arg})[0];if(c){cur=row2doc(c);fill();return}
  if(!sb||!me){go('dash');return}
  cur=blank();fill();setStatus('Loading…');
  sb.from(T).select('*').eq('id',arg).single().then(function(r){if(r.error){if(H.vaultGet){H.vaultGet(arg).then(function(row){if(!row){toast('Could not open that canvas');go('dash');return}cur=row2doc(row);cur.vault=1;fill()},function(){toast('Could not open that canvas');go('dash')});return}toast('Could not open that canvas');go('dash');return}cur=row2doc(r.data);fill()});
}
function setTab(t,show){if(isFs)exitFs();var wsE=$('#v-app .ws');if(wsE&&tab!==t){wsE.classList.remove('swap');void wsE.offsetWidth;wsE.classList.add('swap');clearTimeout(setTab.t);setTab.t=setTimeout(function(){wsE.classList.remove('swap')},260)}tab=t;if(show){var H2=window.AQ&&AQ.hooks,ap=$('#v-app');if(H2&&H2.showSection&&ap&&!ap.classList.contains('v-all'))H2.showSection(t)}$$('.z').forEach(function(z){z.classList.toggle('act',z.dataset.z===t)});$$('#tabbar [data-tab]').forEach(function(b){b.classList.toggle('on',b.dataset.tab===t)});if(t==='sketch')setTimeout(fit,30)}
$('#back').onclick=function(){requestAnimationFrame(function(){go(me?'dash':'landing')})};
$('#save').onclick=function(){if(!me){cur.pending=1;save();toast('Log in to save this canvas');go('auth','signup');return}toast('Saved');saveDoc()};
