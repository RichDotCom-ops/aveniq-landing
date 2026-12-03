"use strict";
/* ---------- cloud ---------- */
function row2doc(r){return{id:r.id,title:toStr(r.title),notes:toStr(r.notes),objs:Array.isArray(r.objs)?r.objs:[],plan:sanitizePlan(r.plan),comments:Array.isArray(r.comments)?r.comments:[],shareId:r.share_id,shareKey:r.share_key,liveRoom:r.live_room||undefined,liveHost:!!r.live_host,liveMode:r.live_mode||'',upd:Date.parse(r.updated_at)}}
function setStatus(t){$('#st').textContent=toStr(t)}
function dkey(){return'aq_dash_'+(me?me.id:'')}
function dcache(){return g(dkey(),[])}
function dset(a){sv(dkey(),a)}
function curRow(){return{id:cur.id,title:cur.title||'Untitled canvas',notes:cur.notes,objs:cur.objs,plan:cur.plan||null,comments:cur.comments||[],share_id:cur.shareId||null,share_key:cur.shareKey||null,live_room:cur.liveRoom||null,live_host:!!cur.liveHost,live_mode:cur.liveMode||null}}
function isSkew(e){return /JWT issued at future|PGRST303/i.test((e&&e.message||'')+(e&&e.code||''))}
function withVault(rows,cb){if(!H.vaultList){cb(rows);return}var t=setTimeout(function(){cb(rows);cb=function(){}},9000);H.vaultList().then(function(v){clearTimeout(t);var ids={};rows.forEach(function(x){ids[x.id]=1});cb(rows.concat(v.filter(function(x){return!ids[x.id]})))},function(){clearTimeout(t);cb(rows)})}
function queue(){setStatus('Saving…');clearTimeout(cloudT);cloudT=setTimeout(function(){saveDoc()},1200)}
function saveDoc(){
  if(!me||!sb)return Promise.resolve();
  if(saving){pend=1;return saving}
  if(cur.vault&&H.vaultSave){save();setStatus('Saving…');saving=H.vaultSave(cur).then(function(id){cur.id=id;save();setStatus('Saved (backup)');return id}).catch(function(){setStatus('Offline · will retry');clearTimeout(retryT);retryT=setTimeout(saveDoc,8000);return null}).then(function(id){saving=null;if(pend){pend=0;queue()}return id});return saving}
  save();var row=curRow();delete row.id;setStatus('Saving…');
  saving=(cur.id?sb.from(T).update(row).eq('id',cur.id).select('id').single():sb.from(T).insert(row).select('id').single())
    .then(function(r){if(r.error&&r.error.code==='PGRST116'){cur.id=null;return saveDoc()}if(r.error&&isSkew(r.error)&&H.vaultSave){cur.vault=1;saving=null;return saveDoc()}if(r.error)throw r.error;retryN=0;warned=0;cur.id=r.data.id;save();var c=curRow();dset([c].concat(dcache().filter(function(x){return x.id!==c.id})));setStatus('Saved');return cur.id})
    .catch(function(err){retryN++;var skew=/JWT issued at future|PGRST303/i.test((err&&err.message||'')+(err&&err.code||''));setStatus(skew?'Sync paused · retrying':'Offline · will retry');if(!warned){warned=1;toast(skew?'Cloud sync is paused. Your work is safe on this device.':'Offline. Saved on this device, will sync later.')}clearTimeout(retryT);retryT=setTimeout(saveDoc,Math.min(60000,5000*Math.pow(2,Math.min(retryN,4))));return null})
    .then(function(id){saving=null;if(pend){pend=0;queue()}return id});
  return saving;
}
window.addEventListener('online',function(){if(me&&cur&&cur.id)saveDoc()});

var dashAll=[],dashLoading=false;
function ago(t){var n=Date.parse(t)||+t||0;if(!n)return'';var s=Math.max(0,(Date.now()-n)/1000);if(s<60)return'just now';if(s<3600)return Math.floor(s/60)+' min ago';if(s<86400)return Math.floor(s/3600)+' h ago';if(s<604800)return Math.floor(s/86400)+' d ago';return new Date(n).toLocaleDateString()}
function dashRows(){
  var q=(($('#d-q')||{}).value||'').trim().toLowerCase(),so=($('#d-sort')||{}).value||'new';
  var r=dashAll.filter(function(x){return!q||(toStr(x.title)+' '+toStr(x.notes)).toLowerCase().indexOf(q)>=0});
  var t=function(x){return Date.parse(x.updated_at)||x.upd||0};
  if(so==='old')r.sort(function(a,b){return t(a)-t(b)});else if(so==='az')r.sort(function(a,b){return toStr(a.title).localeCompare(toStr(b.title))});else if(so==='open'||so==='block'){var cnt=function(x){var P=sanitizePlan(x.plan||{})||{a:[],b:[]};return so==='open'?P.a.filter(function(i){return i&&!i.done}).length:P.b.length};r.sort(function(a,b){return cnt(b)-cnt(a)||t(b)-t(a)})}
  else if(so==='live')r.sort(function(a,b){return(b.live_room?1:0)-(a.live_room?1:0)||t(b)-t(a)});
  else r.sort(function(a,b){return t(b)-t(a)});
  return r;
}
function renderDash(d,loading){
  dashAll=d||[];dashLoading=!!loading;
  var a=0,b=0;dashAll.forEach(function(x){var P=sanitizePlan(x.plan||{});if(P){a+=P.a.filter(function(i){return i&&!i.done}).length;b+=P.b.length}});
  $('#s1').textContent=dashAll.length;$('#s2').textContent=a;$('#s3').textContent=b;
  var rows=dashRows(),box=$('#docs');
  if(!rows.length){
    var searching=(($('#d-q')||{}).value||'').trim();
    box.innerHTML='<div class="dempty"><div class="dorb" aria-hidden="true"><i></i></div><h4>'+(loading?'Loading your canvases…':searching?'No canvases match “'+esc(searching)+'”':'Your first canvas is one click away')+'</h4>'+(loading?'':searching?'<p>Try a different word.</p>':'<p>Write notes, sketch an idea, and turn it into a plan. Start blank or pick a template above.</p><a class="btn" data-go="app" data-arg="new">'+ic('plus')+' New canvas</a>')+'</div>';
    return;
  }
  box.innerHTML=rows.map(function(x){
    var P=sanitizePlan(x.plan||{})||{a:[],b:[]},n=toStr(x.notes).replace(/[#*>_`-]/g,'').replace(/\s+/g,' ').trim().slice(0,110),sh=Array.isArray(x.objs)?x.objs.length:0,open=P.a.filter(function(i){return i&&!i.done}).length;
    return'<article class="dcard"><button class="dopen" data-go="app" data-arg="'+esc(x.id)+'" aria-label="Open '+esc(x.title)+'"></button>'+
      '<div class="dtop"><h3>'+esc(x.title||'Untitled canvas')+(x.live_room?'<span class="dlive">Live</span>':'')+'</h3><span class="dago">'+esc(ago(x.updated_at||x.upd))+'</span></div>'+
      '<p class="dsnip">'+(n?esc(n):'<em>No notes yet</em>')+'</p>'+
      '<div class="dchips"><span>'+ic('check')+open+' open</span><span>'+ic('flag')+P.b.length+(P.b.length===1?' blocker':' blockers')+'</span><span>'+ic('pen')+sh+(sh===1?' shape':' shapes')+'</span></div>'+
      '<div class="dact"><button class="btn sm" data-go="app" data-arg="'+esc(x.id)+'">Open</button><button class="btn ghost sm" data-del="'+esc(x.id)+'">'+ic('trash')+' Delete</button></div></article>';
  }).join('');
}
var dashTry=0,dashT=0;
function dashFail(msg){
  var c=g(dkey(),null);
  if(c&&c.length){renderDash(c);return}
  $('#docs').innerHTML='<p class="empty">Couldn’t load your canvases yet ('+esc(msg)+').'+(/future/i.test(msg)?' This is a server clock problem, not your data. New canvases still save to a backup, and we keep retrying…':'')+' <button class="btn sm" id="dash-retry">Try again</button></p>';
  var b=$('#dash-retry');if(b)b.onclick=function(){dashTry=0;dash()};
}
function dash(){
  var hr=new Date().getHours();$('#d-hi').textContent=(hr<12?'Good morning':hr<18?'Good afternoon':'Good evening')+', '+(me.name||'there').split(' ')[0];var dd=$('#d-date');if(dd)dd.textContent=new Date().toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'});clearTimeout(dashT);
  var c=g(dkey(),null);renderDash(c||[],c===null);if(!sb)return;
  var done=false,timer=setTimeout(function(){if(done)return;done=true;dashFail('slow connection');if(view==='dash'&&dashTry++<90)dashT=setTimeout(dash,10000)},10000);
  sb.from(T).select('*').order('updated_at',{ascending:false}).then(function(r){
    if(done)return;done=true;clearTimeout(timer);
    if(r.error){var m=toStr(r.error.message)||'server error';if(isSkew(r.error)&&H.vaultList)H.vaultList().then(function(all){if(view!=='dash')return;var c=g(dkey(),[]),ids={};all.forEach(function(x){ids[x.id]=1});renderDash(all.concat(c.filter(function(x){return!ids[x.id]})));var n=document.createElement('p');n.className='empty';n.style.marginTop='12px';n.textContent='Older canvases saved before the server clock problem will show up again once it is fixed. New ones save to a backup and appear here.';$('#docs').appendChild(n)},function(){dashFail(m)});else dashFail(m);if(view==='dash'&&dashTry++<90)dashT=setTimeout(dash,10000);return}
    dashTry=0;dset(r.data||[]);withVault(r.data||[],function(all){if(view==='dash')renderDash(all)});
  },function(){if(done)return;done=true;clearTimeout(timer);dashFail('offline');if(view==='dash'&&dashTry++<90)dashT=setTimeout(dash,10000)});
}
$('#docs').onclick=function(e){
  var i=e.target.dataset.del,b=e.target;if(!i)return;
  if(!armed[i]){armed[i]=1;b.textContent='Tap again to delete';setTimeout(function(){armed[i]=0;b.innerHTML=ic('trash')+' Delete'},3000);return}
  armed[i]=0;var old=dcache(),gone=old.filter(function(x){return x.id===i})[0];dset(old.filter(function(x){return x.id!==i}));renderDash(dcache());
  if(cur.id===i){cur.id=null;cur.shareId=cur.shareKey=null;save()}
  if(H.vaultDelete)H.vaultDelete(i).catch(function(){});
  sb.from(T).delete().eq('id',i).then(function(r){if(r.error&&!(gone&&gone.vault)){dset(old);if(view==='dash')renderDash(old);toast('Could not delete. Restored.');return}if(gone&&gone.share_id)sbA.rpc('aveniq_cv_unshare',{p_id:gone.share_id,p_key:gone.share_key})});
};

$('#d-q').oninput=function(){renderDash(dashAll,dashLoading)};
$('#d-sort').onchange=function(){renderDash(dashAll,dashLoading)};
document.addEventListener('click',function(e){
  var t=e.target.closest('[data-tplgo]');if(!t)return;
  var k=t.dataset.tplgo;go('app','new');
  if(k)setTimeout(function(){var c=document.querySelector('[data-tpl="'+k+'"]');if(c)c.click()},80);
});
